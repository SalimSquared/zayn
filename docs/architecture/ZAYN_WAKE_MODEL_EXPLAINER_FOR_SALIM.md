# What are Wake Models? (Hey Zayn Explainer)

You may have noticed some technical errors in Settings like "melspectrogram missing" or "embedding model missing". Here is a plain-language explanation of how "Hey Zayn" works and what those files are.

## 1. Local Hearing (Privacy First)
Unlike some other assistants, Zayn does not send your room's audio to the cloud to listen for his name. He listens **locally** on your computer. To do this, he needs three specific "intelligence files" (Models) installed on your machine.

## 2. The Three Required Files

### A. The "Hearing Machinery" (Runtime Models)
There are two files that act as the base machinery for local hearing. They don't recognize specific words; they just prepare the audio for the next step.
- **melspectrogram.onnx**: Turns sound waves into a visual pattern that a computer can read.
- **embedding_model.onnx**: Analyzes those patterns to find "fingerprints" of speech.

### B. The "Phrase Detector" (Wake Phrase Model)
- **hey_zayn.onnx**: This is the specific file trained to recognize the exact sounds of "Hey Zayn". 

## 3. Why it says "Setup Required"
If any of these three files are missing, Zayn is essentially "deaf" to his wake word. 
- **Push-to-talk** (clicking the button) still works, because it bypasses this detector and sends your recorded command directly to the transcription service.
- **Hey Zayn** will only become active once all three files are detected in your local storage.

## 4. How to fix it
In the next update, we will provide a simple **Setup Wizard** that will help you download or locate these files automatically, so you don't have to manage `.onnx` files manually.

## Summary
- **No cloud audio**: Your room stays private.
- **Local files needed**: Zayn needs "Hearing Models" to work without the cloud.
- **Push-to-talk is the fallback**: If Hey Zayn is not ready, the Talk button is your reliable way to communicate.
