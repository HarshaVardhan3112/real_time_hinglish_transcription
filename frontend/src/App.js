import React, { useState, useRef, useEffect } from 'react';
import useWebSocket, { ReadyState } from 'react-use-websocket';
import './App.css';

function App() {
  const [isRecording, setIsRecording] = useState(false);
  const [transcription, setTranscription] = useState([]);
  
  // Refs are needed to access the latest state inside event listeners/intervals
  const mediaRecorderRef = useRef(null);
  const isRecordingRef = useRef(false); 

  // This automatically uses the server's IP address or 'localhost' depending on where it's running
  const WS_URL = `ws://${window.location.hostname}:8000/ws/transcribe`;

  const { sendMessage, lastMessage, readyState } = useWebSocket(WS_URL, {
      shouldReconnect: (closeEvent) => true,
    });

  // Handle incoming messages (transcribed text)
  useEffect(() => {
    if (lastMessage !== null) {
      setTranscription((prev) => [...prev, lastMessage.data]);
    }
  }, [lastMessage]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      isRecordingRef.current = true;
      setIsRecording(true);

      // Create MediaRecorder
      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      mediaRecorderRef.current = mediaRecorder;

      // When data is available (happens when we stop the recorder)
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0 && readyState === ReadyState.OPEN) {
          console.log("Sending audio chunk...", event.data.size);
          sendMessage(event.data);
        }
      };

      // When the recorder stops, if we are still "recording", start it again immediately
      mediaRecorder.onstop = () => {
        if (isRecordingRef.current) {
          mediaRecorder.start();
        }
      };

      // Start the first recording segment
      mediaRecorder.start();

      // Set up a loop to restart recording every 3 seconds
      // This forces the browser to write a new file header for every chunk
      const intervalId = setInterval(() => {
        if (isRecordingRef.current && mediaRecorder.state === 'recording') {
          mediaRecorder.stop(); // This triggers ondataavailable -> then onstop -> then start()
        }
      }, 3000); // 3 seconds is a good balance for sentence context

      // Store interval ID on the recorder object so we can clear it later
      mediaRecorder.intervalId = intervalId;

    } catch (err) {
      console.error("Error accessing microphone:", err);
      alert("Could not access microphone. Please allow permissions.");
    }
  };

  const stopRecording = () => {
    isRecordingRef.current = false;
    setIsRecording(false);

    if (mediaRecorderRef.current) {
      // Clear the restart interval
      clearInterval(mediaRecorderRef.current.intervalId);
      
      if (mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }

      // Stop all audio tracks to release microphone
      if (mediaRecorderRef.current.stream) {
        mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
      }
    }
  };

  return (
    <div className="App" style={{ padding: '20px', fontFamily: 'Arial' }}>
      <h1>Pelocal AI: Real-time Transcription</h1>
      <p>Speak in Hindi, English, or a mix (Hinglish).</p>

      <div style={{ marginBottom: '20px' }}>
        {!isRecording ? (
          <button 
            onClick={startRecording} 
            disabled={readyState !== ReadyState.OPEN}
            style={{ 
              padding: '10px 20px', 
              fontSize: '16px', 
              backgroundColor: readyState === ReadyState.OPEN ? '#4CAF50' : '#ccc', 
              color: 'white', 
              border: 'none', 
              borderRadius: '5px', 
              cursor: readyState === ReadyState.OPEN ? 'pointer' : 'not-allowed' 
            }}
          >
            Start Recording
          </button>
        ) : (
          <button 
            onClick={stopRecording} 
            style={{ padding: '10px 20px', fontSize: '16px', backgroundColor: '#f44336', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer' }}
          >
            Stop Recording
          </button>
        )}
      </div>

      <div style={{ 
        border: '1px solid #ccc', 
        borderRadius: '10px', 
        padding: '20px', 
        minHeight: '200px', 
        textAlign: 'left', 
        backgroundColor: '#f9f9f9',
        maxWidth: '600px',
        margin: '0 auto'
      }}>
        <h3>Transcript:</h3>
        {transcription.length === 0 ? (
          <span style={{ color: '#888' }}>Waiting for speech...</span>
        ) : (
          transcription.map((text, index) => (
            <p key={index} style={{ margin: '5px 0', borderBottom: '1px solid #eee', paddingBottom: '5px' }}>
              {text}
            </p>
          ))
        )}
      </div>
      
      <div style={{marginTop: '20px', fontSize: '12px', color: '#666'}}>
        Status: {readyState === ReadyState.OPEN ? 'Connected to Server' : 'Connecting...'}
      </div>
    </div>
  );
}

export default App;