"""
vision/camera_stream.py
========================
WellStat Cognitive Building Platform (CBP)
Camera source abstraction, per the architecture spec already agreed:

  CameraSource (abstract)  — get_frame(), is_healthy(), release()
  FileLoopSource            — loops a local video file, reopens on EOF.
                               ACTIVE TODAY via .env config.
  RTSPSource                 — threaded reader, single-slot latest-frame
                               buffer (never blocks callers), auto-reconnect
                               with exponential backoff (2s -> 4s -> 8s,
                               capped at 30s). is_healthy() = last frame
                               received within 5s. Not active today (no
                               camera installed yet) but fully implemented
                               and switchable via CAMERA_SOURCE_TYPE, not
                               stubbed.
  CameraManager               — {zone_name: CameraSource} registry built
                               from .env. get_frame(zone), start_all(),
                               stop_all().

Config (read from environment / .env — see .env.example additions):
  CAMERA_SOURCE_TYPE   FILE | RTSP
  CAMERA_FILE_PATH     path to local video file (used when SOURCE_TYPE=FILE)
  CAMERA_RTSP_URL      rtsp:// URL (used when SOURCE_TYPE=RTSP)
  CAMERA_ZONE          zone label this camera is registered under
"""

import os
import time
import threading
from abc import ABC, abstractmethod


class CameraSource(ABC):
    """Abstract base for anything that can hand back the latest video frame."""

    @abstractmethod
    def get_frame(self):
        """Return the most recent frame (a numpy array) or None if unavailable."""
        raise NotImplementedError

    @abstractmethod
    def is_healthy(self):
        """Return True if this source is currently able to supply fresh frames."""
        raise NotImplementedError

    @abstractmethod
    def release(self):
        """Release any underlying resources (file handles, threads, sockets)."""
        raise NotImplementedError


class FileLoopSource(CameraSource):
    """
    Loops a local video file forever, reopening it from the start whenever
    it reaches EOF. Used for POC / demo purposes where no live camera is
    installed yet (CAMERA_SOURCE_TYPE=FILE).
    """

    def __init__(self, file_path):
        import cv2  # local import so this module loads even without cv2 for callers
                    # that only need the class definitions / CameraManager wiring.
        self._cv2 = cv2
        self.file_path = file_path
        self._lock = threading.Lock()
        self._cap = None
        self._last_frame_ok = False
        self._open()

    def _open(self):
        with self._lock:
            if self._cap is not None:
                self._cap.release()
            self._cap = self._cv2.VideoCapture(self.file_path)
            self._last_frame_ok = self._cap.isOpened()

    def get_frame(self):
        with self._lock:
            if self._cap is None or not self._cap.isOpened():
                self._last_frame_ok = False
                return None

            success, frame = self._cap.read()

            if not success:
                # Reached end of file (or a transient read failure) — loop by
                # reopening the capture from the start.
                self._cap.release()
                self._cap = self._cv2.VideoCapture(self.file_path)
                success, frame = self._cap.read()

            self._last_frame_ok = success
            return frame if success else None

    def is_healthy(self):
        with self._lock:
            return self._cap is not None and self._cap.isOpened() and self._last_frame_ok

    def release(self):
        with self._lock:
            if self._cap is not None:
                self._cap.release()
                self._cap = None


class RTSPSource(CameraSource):
    """
    Threaded RTSP reader with a single-slot latest-frame buffer, so
    get_frame() never blocks the caller on network I/O. Auto-reconnects
    with exponential backoff (2s -> 4s -> 8s, capped at 30s) if the stream
    drops. is_healthy() reports True only if a frame was received within
    the last 5 seconds.

    Not active today (CAMERA_SOURCE_TYPE=FILE for now, no camera installed),
    but fully implemented so switching CAMERA_SOURCE_TYPE=RTSP + setting
    CAMERA_RTSP_URL is all that's needed later — no code changes required.
    """

    INITIAL_BACKOFF_SECONDS = 2
    MAX_BACKOFF_SECONDS = 30
    HEALTHY_WINDOW_SECONDS = 5

    def __init__(self, rtsp_url):
        self.rtsp_url = rtsp_url
        self._lock = threading.Lock()
        self._latest_frame = None
        self._last_frame_time = 0.0
        self._stop_event = threading.Event()
        self._thread = threading.Thread(target=self._run, daemon=True, name="RTSPSource-reader")
        self._thread.start()

    def _run(self):
        import cv2
        backoff = self.INITIAL_BACKOFF_SECONDS

        while not self._stop_event.is_set():
            cap = cv2.VideoCapture(self.rtsp_url)

            if not cap.isOpened():
                cap.release()
                if self._stop_event.wait(timeout=backoff):
                    return
                backoff = min(backoff * 2, self.MAX_BACKOFF_SECONDS)
                continue

            # Connected — reset backoff and read frames until the stream drops.
            backoff = self.INITIAL_BACKOFF_SECONDS

            while not self._stop_event.is_set():
                success, frame = cap.read()
                if not success:
                    break  # stream dropped — fall through to reconnect logic

                with self._lock:
                    self._latest_frame = frame
                    self._last_frame_time = time.time()

            cap.release()

            if self._stop_event.is_set():
                return

            # Stream dropped unexpectedly — wait with exponential backoff before retrying.
            if self._stop_event.wait(timeout=backoff):
                return
            backoff = min(backoff * 2, self.MAX_BACKOFF_SECONDS)

    def get_frame(self):
        with self._lock:
            return self._latest_frame

    def is_healthy(self):
        with self._lock:
            if self._latest_frame is None:
                return False
            return (time.time() - self._last_frame_time) < self.HEALTHY_WINDOW_SECONDS

    def release(self):
        self._stop_event.set()
        self._thread.join(timeout=5)


def _build_source_from_env():
    """
    Builds a single CameraSource from CAMERA_SOURCE_TYPE / CAMERA_FILE_PATH /
    CAMERA_RTSP_URL in the environment. Raises ValueError on misconfiguration.
    """
    source_type = os.environ.get('CAMERA_SOURCE_TYPE', 'FILE').strip().upper()

    if source_type == 'FILE':
        file_path = os.environ.get('CAMERA_FILE_PATH', '').strip()
        if not file_path:
            raise ValueError("CAMERA_SOURCE_TYPE=FILE but CAMERA_FILE_PATH is empty")
        return FileLoopSource(file_path)

    if source_type == 'RTSP':
        rtsp_url = os.environ.get('CAMERA_RTSP_URL', '').strip()
        if not rtsp_url:
            raise ValueError("CAMERA_SOURCE_TYPE=RTSP but CAMERA_RTSP_URL is empty")
        return RTSPSource(rtsp_url)

    raise ValueError(f"Unknown CAMERA_SOURCE_TYPE: {source_type!r} (expected FILE or RTSP)")


class CameraManager:
    """
    Registry of {zone_name: CameraSource}, built from .env.

    Today's config only defines one zone (CAMERA_ZONE), but the registry
    itself is keyed by zone so more cameras/zones can be added later without
    changing callers of get_frame(zone).
    """

    def __init__(self):
        self._sources = {}

    def start_all(self):
        """Builds and starts every configured camera source from the environment."""
        zone = os.environ.get('CAMERA_ZONE', 'MAIN_ENTRANCE').strip()
        source = _build_source_from_env()
        self._sources[zone] = source
        return self

    def get_frame(self, zone):
        source = self._sources.get(zone)
        if source is None:
            return None
        return source.get_frame()

    def is_healthy(self, zone):
        source = self._sources.get(zone)
        if source is None:
            return False
        return source.is_healthy()

    def zones(self):
        return list(self._sources.keys())

    def stop_all(self):
        for source in self._sources.values():
            source.release()
        self._sources.clear()
