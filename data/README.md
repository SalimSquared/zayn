# data/

Local development data folder.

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

Development uses this repo `data/` folder unless `ZAYN_DATA_DIR` is set.
