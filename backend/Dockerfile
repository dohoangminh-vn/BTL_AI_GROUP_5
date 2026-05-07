FROM python:3.10-slim

WORKDIR /app

# Install system dependencies (for opencv and others if needed)
RUN apt-get update && apt-get install -y \
    libgl1 \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements
COPY requirements_backend.txt .
COPY requirements.txt .

# Install PyTorch CPU first (needs special index URL)
RUN pip install --no-cache-dir torch==2.4.1+cpu torchvision==0.19.1+cpu \
    --extra-index-url https://download.pytorch.org/whl/cpu

# Install remaining dependencies (skip torch/torchvision since already installed)
RUN pip install --no-cache-dir -r requirements.txt --extra-index-url https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir -r requirements_backend.txt

# Copy source code
COPY backend ./backend
COPY yolov5 ./yolov5
COPY model ./model
COPY function ./function

# Expose port
EXPOSE 8000

# Start server
CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
