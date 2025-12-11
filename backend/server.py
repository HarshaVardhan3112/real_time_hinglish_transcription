import os
import shutil
import uuid
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from faster_whisper import WhisperModel
import asyncio

app = FastAPI()

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load Model
# 'tiny' or 'base' is faster for CPU. 'small' or 'medium' is better for accuracy/Hinglish.
# We will use 'base' for a balance of speed and accuracy for this demo.
print("Loading model... please wait.")
model = WhisperModel("base", device="cpu", compute_type="int8")
print("Model loaded.")

@app.websocket("/ws/transcribe")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("Client connected")
    
    try:
        while True:
            # Receive audio bytes from frontend
            data = await websocket.receive_bytes()
            
            # Create a temporary file for the audio chunk
            filename = f"temp_{uuid.uuid4()}.webm"
            
            with open(filename, "wb") as f:
                f.write(data)
            
            try:
                # Transcribe the chunk
                # beam_size=1 is faster; language=None allows auto-detection (good for Hinglish)
                segments, info = model.transcribe(filename, beam_size=1)
                
                transcription_text = ""
                for segment in segments:
                    transcription_text += segment.text + " "
                
                # Send text back to client if speech was detected
                if transcription_text.strip():
                    await websocket.send_text(transcription_text.strip())
                    print(f"Detected ({info.language}): {transcription_text}")
            
            except Exception as e:
                print(f"Error processing audio: {e}")
            
            finally:
                # Clean up temp file
                if os.path.exists(filename):
                    os.remove(filename)
                    
    except WebSocketDisconnect:
        print("Client disconnected")
    except Exception as e:
        print(f"Connection error: {e}")

if __name__ == "__main__":
    import uvicorn
    # Run on localhost:8000
    uvicorn.run(app, host="0.0.0.0", port=8000)