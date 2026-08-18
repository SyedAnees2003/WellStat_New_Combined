WellStat CBP — training/ folder
================================

This folder holds everything related to training a custom YOLOv8 model
that detects WellStat IAQ devices from photos/video.

Full step-by-step instructions: docs\YOLO_Device_Training_Guide.md

Folder contents (created as you work through the guide):

  raw_photos\            Your 50-100 source photos of the IAQ device,
                          before upload to Roboflow (Step 1). Not required
                          on disk permanently — used only to feed Roboflow.

  dataset\               Unzipped Roboflow export in YOLOv8 format (Step 4).
    data.yaml               Class list + train/val/test image paths.
    train\images, train\labels    Training images and their bounding-box
                                   label files.
    valid\images, valid\labels    Validation split, used to score the
                                   model during training.
    test\images, test\labels      Optional held-out test split.

  daq_device\             Created automatically by the "yolo train" command
                           (Step 5). Contains:
    weights\best.pt          The best-performing trained model checkpoint.
                              This is the file to deploy — copy it to
                              vision\iaq_device_model.pt when ready
                              (Step 7).
    weights\last.pt          Final-epoch checkpoint (useful for resuming
                              training later; not used for deployment).
    results.png               Training/validation loss & mAP curves.
    confusion_matrix.png       Class confusion matrix for a quick sanity
                                check of model quality.

  test_model.py           Script that loads best.pt and runs it against a
                           test image or video, saving annotated output
                           with bounding boxes drawn (Step 6).

  test_output\             Created by test_model.py. Contains annotated
                           output images/video from test runs.

Quick reference — train the model:
  cd D:\2026\Wellstat\CBP
  yolo train model=yolov8n.pt data=training\dataset\data.yaml epochs=50 imgsz=640 batch=8 project=training name=daq_device

Quick reference — test the trained model:
  python training\test_model.py --source sample_video.mp4

See the full guide (docs\YOLO_Device_Training_Guide.md) for photo
requirements, Roboflow labelling steps, parameter explanations, and
integration instructions for vision\yolo_counter.py.
