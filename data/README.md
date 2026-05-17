# data/

Legacy local development data folder.

This folder is for local-only generated files:

- original documents
- extracted JSON
- audio cache
- rendered page images

Production Mac app storage lives in:

```
~/Library/Application Support/com.zayn/data
```

The installed app expects Zayn reference voice clips at:

```
~/Library/Application Support/com.zayn/data/voice_prompts/profiles/zayn/zayn_en_reference.wav
~/Library/Application Support/com.zayn/data/voice_prompts/profiles/zayn/zayn_ar_reference.wav
```

Current runtime storage defaults to the App Support directory above, even in
Tauri dev mode. This repo `data/` folder is retained as a migration/source
location for older local files and ignored generated fixtures.
