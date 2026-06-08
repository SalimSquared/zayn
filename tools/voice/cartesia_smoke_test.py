import os
import sys
import json
import requests
from pathlib import Path

# Add project root to sys.path to allow importing engine
sys.path.append(os.getcwd())

from engine.settings.local_settings import get_settings

def run_smoke_test():
    print("Starting Cartesia Voice Smoke Test...")
    
    settings = get_settings()
    
    # 1. Get configuration
    tts_config = settings.get("tts", {}).get("cartesia", {})
    stt_config = settings.get("voice_input", {}).get("cartesia", {})
    
    api_key = tts_config.get("api_key") or stt_config.get("api_key")
    if not api_key:
        print("ERROR: Cartesia API key not found in settings.")
        sys.exit(1)
    
    voice_id = tts_config.get("voice_id")
    if not voice_id:
        print("ERROR: Cartesia voice_id not found in settings.")
        sys.exit(1)

    print(f"Using Voice ID: {voice_id}")
    
    # 2. Sonic TTS Test
    print("\n--- Testing Cartesia Sonic TTS ---")
    tts_url = "https://api.cartesia.ai/tts/bytes"
    tts_headers = {
        "X-API-Key": api_key,
        "Cartesia-Version": "2026-03-01",
        "Content-Type": "application/json",
    }
    tts_payload = {
        "model_id": "sonic-3.5",
        "transcript": "Open Reader.",
        "voice": {
            "mode": "id",
            "id": voice_id,
        },
        "output_format": {
            "container": "wav",
            "encoding": "pcm_s16le",
            "sample_rate": 44100
        },
        "language": "en",
        "generation_config": {
            "speed": 1,
            "volume": 1
        }
    }
    
    try:
        response = requests.post(tts_url, headers=tts_headers, json=tts_payload, timeout=30)
        if response.status_code != 200:
            print(f"TTS_FAILED: HTTP {response.status_code}")
            print(response.text)
            sys.exit(1)
            
        temp_wav = Path("cartesia_smoke_test_temp.wav")
        with open(temp_wav, "wb") as f:
            f.write(response.content)
            
        print("TTS_OK")
        print(f"Content Type: {response.headers.get('Content-Type')}")
        print(f"Byte Size: {len(response.content)}")
        print(f"Path: {temp_wav}")
        
    except Exception as e:
        print(f"TTS_ERROR: {str(e)}")
        sys.exit(1)
        
    # 3. Ink STT Test
    print("\n--- Testing Cartesia Ink STT ---")
    stt_url = "https://api.cartesia.ai/stt"
    stt_headers = {
        "X-API-Key": api_key,
        "Cartesia-Version": "2026-03-01",
        "Accept": "application/json",
    }
    
    try:
        files = {
            'file': (str(temp_wav), open(temp_wav, 'rb'), 'audio/wav')
        }
        data = {
            'model': 'ink-whisper',
            'language': 'en'
        }
        
        response = requests.post(stt_url, headers=stt_headers, files=files, data=data, timeout=30)
        if response.status_code != 200:
            print(f"STT_FAILED: HTTP {response.status_code}")
            print(response.text)
            sys.exit(1)
            
        result = response.json()
        print("STT_OK")
        print(f"Returned Transcript: \"{result.get('text')}\"")
        print(f"Request ID: {response.headers.get('X-Request-ID')}")
        
        # Cleanup
        if temp_wav.exists():
            temp_wav.unlink()
            
        if "Open Reader" in result.get('text', '').replace('.', ''):
            print("\nSMOKE TEST PASSED: Provider layer is working perfectly.")
        else:
            print(f"\nSMOKE TEST WARNING: Transcript mismatch. Expected 'Open Reader', got '{result.get('text')}'")
            
    except Exception as e:
        print(f"STT_ERROR: {str(e)}")
        sys.exit(1)

if __name__ == "__main__":
    run_smoke_test()
