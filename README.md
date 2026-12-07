# वाणी — बात करो, बनाओ

> **liquid-glass build** — काली पृष्ठभूमि, बड़ा टाइटल, नीली ग्लास-पिल, गोल बटन,
> नीचे SDF कोड-पैनल (वही कोड जो स्क्रीन पर शीशा बनाता है) और "कमेंट करें…" बार।

टेक्स्ट-चैट + चित्र-निर्माण का एक छोटा standalone स्टूडियो। Google से साइन-इन,
और आपकी **अपनी API कुंजी** — एक **अलग विंडो** में डाली जाती है, चैट में नहीं।

---

## क्या-क्या है

| हिस्सा | क्या करता है |
|---|---|
| **बात** मोड | Gemini (streamGenerateContent) या OpenAI-कॉम्पैटिबल (/chat/completions) — उत्तर stream होते हुए |
| **चित्र** मोड | Gemini image model (gemini-2.5-flash-image) या OpenAI-कॉम्पैटिबल (/images/generations) |
| **🗝️ कुंजी विंडो** | keys.html — अलग popup window: दोनों providers की कुंजी, मॉडल नाम, Firebase config |
| **Google से जुड़ें** | Firebase Auth (Google provider) — popup sign-in, avatar/नाम टॉप-बार में |
| **Provider चुनें** | जेमिनी ↔ OpenAI-कॉम्पैटिबल, कुंजी विंडो में बदला जाता है |
| **/api/proxy** | OpenAI-कॉम्पैटिबल प्रोवाइडर CORS बंद रखते हैं — यह allow-list वाला पास-थ्रू है |
| **NVIDIA provider** | एक ही nvapi-कुंजी से करीब-तीस मॉडल — बात, कोड, वीडियो समझना, एम्बेडिंग, सुरक्षा |
| **मॉडल रेल** | होम पेज पर दाईं ओर एक खड़ी लकीर — दबाए रखो तो पूरा मॉडल-ड्रॉअर खुलता है |
| **SDF पैनल** | नीचे का कोड-पैनल ग्लास-पिल पर चल रहे SDF का असली सोर्स दिखाता है (talk.js / art.js / keys.js / sign.js) |

## कुंजी कहाँ रहती है

- ब्राउज़र में (localStorage) — तभी जब "इस ब्राउज़र में याद रखें" चालू हो।
- याद न रखें → कुंजी सिर्फ़ उस सत्र के memory में (मुख्य विंडो को postMessage से दी जाती है)।
- सर्वर पर कुंजी कभी सहेजी नहीं जाती; proxy उसे आगे ही भेज देता है, लॉग नहीं करता।
- मुख्य विंडो में कुंजी की हालत हमेशा दिखती है (कुंजी — तैयार / नहीं)।

---

## चलाने का तरीका

### 1. लोकल (बिना deploy)

    cd vaani
    python3 -m http.server 8080 --directory public
    # → http://localhost:8080

> लोकल पर Gemini सीधे चलता है; OpenAI-कॉम्पैटिबल के लिए proxy चाहिए,
> वह सिर्फ़ Worker पर चलता है (नीचे deploy देखें)।

### 2. Cloudflare Worker पर

    npm i -g wrangler@4
    wrangler deploy --keep-vars

- Worker का नाम: vaani → पता मिलेगा https://vaani.<subdomain>.workers.dev
- --keep-vars ज़रूरी है, वरना dashboard के secrets मिट जाते हैं।
- wrangler.toml में PROXY_ALLOWLIST से तय है कि proxy किन hosts तक पहुँच सकता है।

### 3. जाँच (Playwright)

    node scripts/check.mjs

(मोबाइल 390x844 @2x + डेस्कटॉप renders, element गिनती, console errors)

---

## कुंजी कैसे भरें (एक बार)

1. **Google जेमिनी** — aistudio.google.com/apikey से कुंजी बनाएँ।
2. **OpenAI-कॉम्पैटिबल** — बेस URL + कुंजी (जैसे https://api.xkiro.com/v1)।
3. **Google साइन-इन (Firebase)**
   - Firebase console → नया Web app जोड़ें
   - Project settings → Your apps → SDK setup and configuration → वहाँ से apiKey, authDomain, projectId, appId कॉपी करें
   - Authentication → Sign-in method → Google चालू करें
   - Authorized domains में अपनी साइट का पता जोड़ें (localhost भी)

ये सब कुंजी विंडो में भरें → **कुंजी सहेजें**। मुख्य विंडो तुरंत अपडेट हो जाती है।

---


## मॉडल रेल (नया)

- होम पेज पर दाईं ओर एक पतली खड़ी लकीर — उसे दबाए रखो (आधा सेकंड) तो मॉडल-ड्रॉअर खुल जाता है; टैप करने पर भी खुल जाता है।
- ड्रॉअर में मॉडल आपके खाते से लाए जाते हैं (v1/models), श्रेणियों में बँटे दिखते हैं: बात · कोड · तस्वीर समझना · वीडियो · एम्बेडिंग · सुरक्षा · आवाज़ · तस्वीर बनाना · अन्य।
- हर कार्ड पर लोगो (वेंडर रंग का बैज), मॉडल का नाम, उसका काम, और आपका उपयोग (इसी ब्राउज़र में कितनी बार चलाया)।
- कार्ड को दबाए रखो → विवरण खुलता है (पहचान, वर्ग, विशेषताएँ, उपयोग) और इसे चुनें दबाने से वह मॉडल चलने लगता है।
- जो मॉडल खाते में नहीं हैं, वे खाते में नहीं — बताकर दिखाए जाते हैं।

## फ़ाइलें

    public/
      index.html          मुख्य ऐप (बात + चित्र)
      keys.html           अलग कुंजी-विंडो
      assets/styles.css   डिज़ाइन टोकन + लेआउट
      assets/app.js       चैट/चित्र लॉजिक, Firebase Auth, provider switch
      assets/keys.js       कुंजी विंडो लॉजिक
      assets/catalog.js    मॉडल कैटलॉग, श्रेणियाँ, लोगो, उपयोग गिनती
      assets/rail.js       मॉडल रेल (खड़ी लकीर + होल्ड + ड्रॉअर)
    src/worker.js         static serve + /api/proxy
    wrangler.toml         Worker + assets + proxy allow-list
    scripts/check.mjs      Playwright जाँच (31 checks)
    scripts/proxy-check.mjs असली proxy से NVIDIA end-to-end जाँच

## सुरक्षा

- proxy सिर्फ़ allow-list के hosts तक जाता है (SSRF guard)।
- कुंजी सर्वर पर सहेजी नहीं जाती, लॉग नहीं होती।
- मुख्य साइट (teom) से यह पूरी तरह अलग Worker है — उसका कोई हिस्सा नहीं छुआ गया।
