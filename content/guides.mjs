/*
 * Farmer guides: original, evergreen explainers shown at /guides.html and
 * /guide-<slug>.html. Every text is a [English, Hindi] pair.
 *
 * To add a guide: append an entry below, then run
 *   node scripts/generate-guides.mjs
 * which regenerates the guide pages and the sitemap entries.
 *
 * Content rules (keep them when you edit):
 *  - Evergreen explanations only. No live prices, no invented statistics.
 *  - Worked examples must be labelled as examples, never as real records.
 *  - Point to official sources for anything that changes (MSP, warnings, schemes).
 */

export const UPDATED = "2026-12-23";
export const UPDATED_LABEL = ["23 December 2026", "23 दिसंबर 2026"];

export const SOURCES = {
  agmarknet: { label: ["AGMARKNET (Government of India)", "AGMARKNET (भारत सरकार)"], url: "https://agmarknet.gov.in/" },
  datagov: { label: ["Current Daily Mandi Price Dataset — Open Government Data Platform India", "Current Daily Mandi Price Dataset — Open Government Data Platform India"], url: "https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi" },
  ogdLicense: { label: ["Government Open Data License - India", "Government Open Data License - India"], url: "https://data.gov.in/Godl" },
  imd: { label: ["India Meteorological Department", "भारत मौसम विज्ञान विभाग (IMD)"], url: "https://mausam.imd.gov.in/" },
  weatherapi: { label: ["WeatherAPI.com documentation", "WeatherAPI.com दस्तावेज़"], url: "https://www.weatherapi.com/docs/" },
  openmeteo: { label: ["Open-Meteo weather data", "Open-Meteo मौसम डेटा"], url: "https://open-meteo.com/" },
  osm: { label: ["OpenStreetMap copyright and licence", "OpenStreetMap कॉपीराइट और लाइसेंस"], url: "https://www.openstreetmap.org/copyright" },
  cacp: { label: ["Commission for Agricultural Costs and Prices (CACP)", "कृषि लागत एवं मूल्य आयोग (CACP)"], url: "https://cacp.dacnet.nic.in/" },
  agriwelfare: { label: ["Department of Agriculture & Farmers Welfare", "कृषि एवं किसान कल्याण विभाग"], url: "https://agriwelfare.gov.in/" },
};

export const DISCLAIMER = [
  "This guide is general information. It is not agricultural, financial or legal advice. Confirm important decisions with your local mandi, agriculture officer or the relevant official source.",
  "यह गाइड सामान्य जानकारी है। यह कृषि, वित्तीय या कानूनी सलाह नहीं है। कोई भी बड़ा फ़ैसला लेने से पहले अपनी स्थानीय मंडी, कृषि अधिकारी या संबंधित सरकारी स्रोत से पुष्टि करें।",
];

export const GUIDES = [
  /* ------------------------------------------------------------------ 1 */
  {
    slug: "reading-mandi-price-reports",
    title: [
      "How to read a mandi price report: minimum, maximum and modal price",
      "मंडी भाव रिपोर्ट कैसे पढ़ें: न्यूनतम, अधिकतम और मॉडल भाव",
    ],
    description: [
      "A plain-language guide to every field in a government mandi price record: market, variety, arrival date, unit and the minimum, maximum and modal price, with a worked example.",
      "सरकारी मंडी भाव रिकॉर्ड के हर कॉलम (मंडी, किस्म, आवक की तारीख, इकाई, न्यूनतम, अधिकतम और मॉडल भाव) की आसान भाषा में जानकारी, उदाहरण सहित।",
    ],
    summary: [
      "What each field in a mandi record means and how to avoid the most common reading mistakes.",
      "मंडी रिकॉर्ड के हर कॉलम का मतलब और पढ़ने की आम गलतियों से बचने के तरीके।",
    ],
    takeaways: [
      ["Read the price range, the arrival date, the variety and the unit together, never one number alone.",
       "भाव की सीमा, आवक की तारीख, किस्म और इकाई को साथ में पढ़ें, केवल एक संख्या को नहीं।"],
      ["The modal price is the price at which most of the reported trades took place, so it is usually the best single reference.",
       "मॉडल भाव वह भाव है जिस पर ज़्यादातर दर्ज सौदे हुए, इसलिए यह आमतौर पर सबसे उपयोगी एक संख्या होती है।"],
      ["A reported price describes trades that already happened. It is not an offer from any buyer.",
       "दर्ज भाव हो चुके सौदों का ब्योरा है। यह किसी खरीदार का प्रस्ताव नहीं है।"],
    ],
    sections: [
      {
        heading: ["What a mandi price record contains", "मंडी भाव रिकॉर्ड में क्या होता है"],
        paragraphs: [
          ["Each record in the government's mandi data describes one commodity in one market on one day. It normally lists the state, district and market, the commodity with its variety and grade, the arrival date, the unit of the price, and three prices: minimum, maximum and modal. Rate-GPT shows these fields as the government source reported them and adds the time it fetched the record, so you can judge how fresh the information is.",
           "सरकारी मंडी डेटा का हर रिकॉर्ड एक दिन में एक मंडी की एक फसल का ब्योरा देता है। इसमें आमतौर पर राज्य, ज़िला और मंडी, फसल, उसकी किस्म और ग्रेड, आवक की तारीख, भाव की इकाई और तीन भाव (न्यूनतम, अधिकतम और मॉडल) दिए होते हैं। Rate-GPT ये कॉलम वैसे ही दिखाता है जैसे सरकारी स्रोत ने दर्ज किए हैं, और साथ में रिकॉर्ड लेने का समय भी जोड़ता है ताकि आप जानकारी की ताज़गी परख सकें।"],
        ],
      },
      {
        heading: ["Minimum, maximum and modal price", "न्यूनतम, अधिकतम और मॉडल भाव"],
        paragraphs: [
          ["The minimum price is the lowest price reported for that commodity in that market on that day, and the maximum price is the highest. The gap between them shows how much quality, variety and individual bargaining affected the day's trades. The modal price is the price at which most of the reported trades took place. Because it describes the middle of the activity rather than the extremes, it is usually the most useful single number for a quick comparison.",
           "न्यूनतम भाव उस दिन उस मंडी में उस फसल के लिए दर्ज सबसे कम कीमत है और अधिकतम भाव सबसे अधिक। दोनों के बीच का फ़र्क बताता है कि गुणवत्ता, किस्म और अलग-अलग मोल-भाव का उस दिन के सौदों पर कितना असर पड़ा। मॉडल भाव वह कीमत है जिस पर ज़्यादातर दर्ज सौदे हुए। यह दोनों छोर के बजाय सौदों के बीच की स्थिति दिखाता है, इसलिए त्वरित तुलना के लिए आमतौर पर सबसे उपयोगी संख्या होती है।"],
          ["A wide gap between the minimum and maximum usually points to mixed quality or very different lots on sale. A narrow gap suggests a more uniform product and steadier trading.",
           "न्यूनतम और अधिकतम भाव के बीच बड़ा फ़ासला आमतौर पर मिली-जुली गुणवत्ता या बहुत अलग-अलग खेपों की ओर इशारा करता है। कम फ़ासला ज़्यादा एक जैसी उपज और स्थिर कारोबार दिखाता है।"],
        ],
      },
      {
        heading: ["A worked example", "एक उदाहरण"],
        paragraphs: [
          ["Example only, not a real record: wheat with a minimum of Rs 2,300, a maximum of Rs 2,550 and a modal price of Rs 2,425 per quintal on the arrival date. A lot of ordinary quality would most likely have traded close to Rs 2,425 per quintal. A lot with poor quality or high moisture could sell nearer Rs 2,300, while an unusually clean, graded lot could reach the top of the range. None of these figures promises that your own produce will fetch the same price.",
           "केवल उदाहरण, असली रिकॉर्ड नहीं: आवक की तारीख पर गेहूँ का न्यूनतम भाव ₹2,300, अधिकतम ₹2,550 और मॉडल भाव ₹2,425 प्रति क्विंटल। सामान्य गुणवत्ता की खेप के ₹2,425 प्रति क्विंटल के आसपास बिकने की संभावना सबसे ज़्यादा रही होगी। कमज़ोर गुणवत्ता या ज़्यादा नमी वाली खेप ₹2,300 के क़रीब बिक सकती है, जबकि असाधारण रूप से साफ़ और ग्रेड की गई खेप सीमा के ऊपरी छोर तक पहुँच सकती है। इनमें से कोई भी संख्या यह वादा नहीं करती कि आपकी उपज को यही भाव मिलेगा।"],
        ],
      },
      {
        heading: ["Four checks before you trust a number", "किसी संख्या पर भरोसा करने से पहले चार जाँच"],
        list: [
          ["Arrival date: confirm that the record is recent. A price from several days ago may not describe today's market.",
           "आवक की तारीख: देखें कि रिकॉर्ड हाल का है। कई दिन पुराना भाव आज की मंडी की स्थिति न दिखाए, यह हो सकता है।"],
          ["Unit: most prices are per quintal (100 kg), but always read the unit shown with the record.",
           "इकाई: ज़्यादातर भाव प्रति क्विंटल (100 किलो) होते हैं, लेकिन रिकॉर्ड के साथ दिखाई गई इकाई हमेशा पढ़ें।"],
          ["Variety and grade: a different variety or grade is a different product and can carry a different price.",
           "किस्म और ग्रेड: अलग किस्म या ग्रेड अलग उपज है और उसका भाव भी अलग हो सकता है।"],
          ["Market: compare the same crop in the same market, or in nearby markets, instead of mixing locations.",
           "मंडी: एक ही फसल की तुलना उसी मंडी में या आसपास की मंडियों में करें, अलग-अलग जगहों को न मिलाएँ।"],
        ],
      },
      {
        heading: ["What a price record is not", "भाव रिकॉर्ड क्या नहीं है"],
        paragraphs: [
          ["A mandi price record reports trades that have already happened. It is not a buyer's offer, a guaranteed price, a forecast, or advice to sell or hold. Transport, loading, commission, weighing and other market charges depend on the market and the arrangement, and they can reduce what finally reaches you.",
           "मंडी भाव रिकॉर्ड हो चुके सौदों की जानकारी देता है। यह किसी खरीदार का प्रस्ताव, गारंटीशुदा भाव, पूर्वानुमान या बेचने या रोकने की सलाह नहीं है। ढुलाई, लदाई, कमीशन, तौल और बाज़ार के दूसरे खर्च मंडी और व्यवस्था पर निर्भर करते हैं और अंत में आपके हाथ आने वाली रकम को घटा सकते हैं।"],
        ],
      },
    ],
    sources: ["agmarknet", "datagov", "ogdLicense"],
    related: ["quintal-kg-tonne-price-conversion", "why-mandi-prices-differ", "how-rate-gpt-gets-its-data"],
  },

  /* ------------------------------------------------------------------ 2 */
  {
    slug: "quintal-kg-tonne-price-conversion",
    title: [
      "Quintal, kilogram and tonne: converting mandi prices without mistakes",
      "क्विंटल, किलो और टन: मंडी भाव को बिना गलती बदलना",
    ],
    description: [
      "How to convert mandi prices between quintal, kilogram and tonne, why wholesale and retail prices cannot be compared directly, and how to estimate what a lot is worth before deductions.",
      "मंडी भाव को क्विंटल, किलो और टन में कैसे बदलें, थोक और खुदरा भाव की सीधी तुलना क्यों नहीं होती, और कटौती से पहले खेप की कीमत का अंदाज़ा कैसे लगाएँ।",
    ],
    summary: [
      "Simple conversion rules with worked examples, and the mistakes that make prices look better or worse than they are.",
      "उदाहरणों के साथ आसान रूपांतरण नियम, और वे गलतियाँ जिनसे भाव असली से बेहतर या ख़राब दिखने लगते हैं।",
    ],
    takeaways: [
      ["1 quintal = 100 kg, and 1 tonne = 10 quintal = 1,000 kg.",
       "1 क्विंटल = 100 किलो, और 1 टन = 10 क्विंटल = 1,000 किलो।"],
      ["To change a price per quintal into a price per kg, divide by 100.",
       "प्रति क्विंटल भाव को प्रति किलो भाव में बदलने के लिए 100 से भाग दें।"],
      ["Never compare a wholesale price per quintal with a retail price per kg without converting it and allowing for costs.",
       "थोक भाव (प्रति क्विंटल) की तुलना खुदरा भाव (प्रति किलो) से बिना बदले और खर्चों का हिसाब लगाए कभी न करें।"],
    ],
    sections: [
      {
        heading: ["The three units", "तीन इकाइयाँ"],
        paragraphs: [
          ["Mandi prices in India are usually reported per quintal. A quintal is 100 kilograms, and a tonne is 1,000 kilograms, which is 10 quintals. Some commodities, such as certain fruits, flowers or coconuts, may be reported per number, per dozen or in other units, so the unit shown beside a record always decides how it should be read.",
           "भारत में मंडी भाव आमतौर पर प्रति क्विंटल दर्ज किए जाते हैं। एक क्विंटल 100 किलो का होता है और एक टन 1,000 किलो यानी 10 क्विंटल का। कुछ उपज, जैसे कुछ फल, फूल या नारियल, प्रति नग, प्रति दर्जन या दूसरी इकाइयों में दर्ज हो सकती हैं, इसलिए रिकॉर्ड के साथ दिखाई गई इकाई ही तय करती है कि उसे कैसे पढ़ना है।"],
        ],
      },
      {
        heading: ["Simple conversion rules", "रूपांतरण के आसान नियम"],
        list: [
          ["Price per quintal ÷ 100 = price per kilogram.", "प्रति क्विंटल भाव ÷ 100 = प्रति किलो भाव।"],
          ["Price per kilogram × 100 = price per quintal.", "प्रति किलो भाव × 100 = प्रति क्विंटल भाव।"],
          ["Price per quintal × 10 = price per tonne.", "प्रति क्विंटल भाव × 10 = प्रति टन भाव।"],
          ["Price per tonne ÷ 10 = price per quintal.", "प्रति टन भाव ÷ 10 = प्रति क्विंटल भाव।"],
        ],
      },
      {
        heading: ["A worked example", "एक उदाहरण"],
        paragraphs: [
          ["Example only: a price of Rs 2,425 per quintal equals Rs 24.25 per kg (2,425 ÷ 100) and Rs 24,250 per tonne (2,425 × 10). If you plan to sell 18 quintals at that price, the gross value is 18 × 2,425 = Rs 43,650 before any deductions.",
           "केवल उदाहरण: ₹2,425 प्रति क्विंटल का भाव ₹24.25 प्रति किलो (2,425 ÷ 100) और ₹24,250 प्रति टन (2,425 × 10) के बराबर है। अगर आप इसी भाव पर 18 क्विंटल बेचने की योजना बना रहे हैं, तो किसी भी कटौती से पहले कुल मूल्य 18 × 2,425 = ₹43,650 होगा।"],
        ],
      },
      {
        heading: ["Why wholesale and retail prices differ", "थोक और खुदरा भाव में अंतर क्यों होता है"],
        paragraphs: [
          ["A mandi price is a wholesale price paid for a lot. The price a household pays in a shop is a retail price that also covers transport, storage, wastage, labour, the retailer's margin and any local fees. A vegetable reported at a low price per kg in the mandi will therefore be sold at a higher price in a neighbourhood shop. That difference is not automatically unfair; it simply has to be understood before you compare the two.",
           "मंडी भाव एक खेप के लिए चुकाया गया थोक भाव है। घर के लोग दुकान पर जो कीमत देते हैं वह खुदरा भाव है, जिसमें ढुलाई, भंडारण, बर्बादी, मज़दूरी, दुकानदार का मुनाफ़ा और स्थानीय शुल्क भी शामिल होते हैं। इसलिए मंडी में प्रति किलो कम भाव पर दर्ज सब्ज़ी मोहल्ले की दुकान पर ऊँचे भाव पर बिकेगी। यह अंतर अपने-आप अनुचित नहीं है; दोनों की तुलना करने से पहले बस इसे समझ लेना ज़रूरी है।"],
        ],
      },
      {
        heading: ["Deductions to remember", "कटौतियाँ जो याद रखनी हैं"],
        paragraphs: [
          ["What reaches you can differ from the headline figure. Depending on the market and the arrangement, there may be charges for weighing, loading and unloading, commission, packaging and transport. Ask the buyer or commission agent about the deductions in advance and write them down, so that you compare the net amount and not only the quoted rate.",
           "आपके हाथ में आने वाली रकम बताए गए भाव से अलग हो सकती है। मंडी और व्यवस्था के अनुसार तौल, लदाई-उतराई, कमीशन, पैकिंग और ढुलाई के शुल्क लग सकते हैं। खरीदार या कमीशन एजेंट से कटौतियों के बारे में पहले ही पूछ लें और लिख लें, ताकि आप केवल बताए गए भाव की नहीं, बल्कि शुद्ध रकम की तुलना करें।"],
        ],
      },
      {
        heading: ["How the unit switch on Rate-GPT works", "Rate-GPT पर इकाई बदलने की सुविधा कैसे काम करती है"],
        paragraphs: [
          ["On the Mandi Prices page you can show quintal records in kilograms. This conversion applies only to records reported per quintal. Records in any other unit are shown exactly as the government source reported them, so a price is never converted incorrectly.",
           "Mandi Prices पेज पर आप क्विंटल वाले रिकॉर्ड किलो में देख सकते हैं। यह रूपांतरण केवल प्रति क्विंटल दर्ज रिकॉर्ड पर लागू होता है। किसी और इकाई वाले रिकॉर्ड वैसे ही दिखाए जाते हैं जैसे सरकारी स्रोत ने दर्ज किए, ताकि कोई भाव गलत तरीके से न बदला जाए।"],
        ],
      },
    ],
    sources: ["agmarknet"],
    related: ["reading-mandi-price-reports", "why-mandi-prices-differ", "keep-your-own-price-record"],
  },

  /* ------------------------------------------------------------------ 3 */
  {
    slug: "why-mandi-prices-differ",
    title: [
      "Why mandi prices differ from one market to another",
      "अलग-अलग मंडियों में भाव अलग क्यों होते हैं",
    ],
    description: [
      "The real reasons nearby mandis report different prices for the same crop (quality, arrivals, demand, transport, charges and reporting) and a fair way to compare two markets.",
      "एक ही फसल के लिए पास की मंडियों में भाव अलग क्यों दर्ज होते हैं (गुणवत्ता, आवक, माँग, ढुलाई, शुल्क और रिपोर्टिंग), और दो मंडियों की निष्पक्ष तुलना का तरीका।",
    ],
    summary: [
      "Why the same crop can sell for different prices a few kilometres apart, and how to compare markets fairly.",
      "कुछ किलोमीटर के फ़ासले पर एक ही फसल अलग भाव पर क्यों बिकती है, और मंडियों की निष्पक्ष तुलना कैसे करें।",
    ],
    takeaways: [
      ["Quality, variety, daily arrivals and demand move prices, even between nearby mandis.",
       "गुणवत्ता, किस्म, रोज़ की आवक और माँग भाव को बदलती हैं, पास की मंडियों के बीच भी।"],
      ["Transport, storage and market charges change what a farmer actually receives.",
       "ढुलाई, भंडारण और मंडी के शुल्क किसान के हाथ में आने वाली असली रकम को बदल देते हैं।"],
      ["Compare the same crop, variety, date and unit before drawing a conclusion.",
       "कोई निष्कर्ष निकालने से पहले एक ही फसल, किस्म, तारीख और इकाई की तुलना करें।"],
    ],
    sections: [
      {
        heading: ["Quality, variety and grade", "गुणवत्ता, किस्म और ग्रेड"],
        paragraphs: [
          ["Two lots of the same crop are rarely identical. Differences in variety, grain size, moisture, cleanliness, colour and freshness change what a buyer is willing to pay. A market that mostly receives a premium variety can report higher prices than a market that mostly receives an ordinary one, even when the two are only a short distance apart.",
           "एक ही फसल की दो खेपें शायद ही कभी बिल्कुल एक जैसी होती हैं। किस्म, दाने का आकार, नमी, सफ़ाई, रंग और ताज़गी के फ़र्क से खरीदार की देने की इच्छा बदल जाती है। जिस मंडी में ज़्यादातर बेहतर किस्म आती है, वहाँ भाव उस मंडी से ऊँचे दर्ज हो सकते हैं जहाँ साधारण किस्म आती है, भले ही दोनों में थोड़ी ही दूरी हो।"],
        ],
      },
      {
        heading: ["Supply and demand on the day", "उस दिन की आवक और माँग"],
        paragraphs: [
          ["When a large quantity arrives in one market on the same day, prices tend to soften; when arrivals are small, prices tend to firm up. Harvest peaks, festivals, wedding seasons, heavy rain, road closures and strikes can all change arrivals and demand within a few days. This is why a price that was typical last week may not be typical today.",
           "जब किसी मंडी में एक ही दिन बड़ी मात्रा में उपज आती है, तो भाव नरम पड़ने लगते हैं; आवक कम हो तो भाव मज़बूत होते हैं। कटाई का चरम, त्योहार, शादी का मौसम, भारी बारिश, सड़कों का बंद होना और हड़ताल कुछ ही दिनों में आवक और माँग को बदल सकते हैं। इसीलिए पिछले हफ़्ते का सामान्य भाव आज सामान्य न भी हो।"],
        ],
      },
      {
        heading: ["Distance, transport and storage", "दूरी, ढुलाई और भंडारण"],
        paragraphs: [
          ["Produce has to travel from the farm to the mandi and from the mandi to the consumer. A market far from large consuming centres may pay less because traders must cover a longer journey, while a market close to a city may pay more. Cold storage and warehouse availability also matter, especially for perishable crops that cannot wait for a better price.",
           "उपज को खेत से मंडी और मंडी से उपभोक्ता तक पहुँचना होता है। बड़े उपभोग केंद्रों से दूर की मंडी में व्यापारी को लंबा सफ़र तय करना पड़ता है, इसलिए वहाँ भाव कम मिल सकता है, जबकि शहर के पास की मंडी में ज़्यादा। कोल्ड स्टोरेज और गोदाम की उपलब्धता भी मायने रखती है, ख़ासकर जल्दी ख़राब होने वाली फसलों के लिए जो बेहतर भाव का इंतज़ार नहीं कर सकतीं।"],
        ],
      },
      {
        heading: ["Market charges and practices", "मंडी के शुल्क और तौर-तरीके"],
        paragraphs: [
          ["Trading methods, commission arrangements, weighing practices and fees differ from state to state and sometimes from market to market. Two mandis can therefore report the same price per quintal and still leave a farmer with different amounts after charges are deducted.",
           "व्यापार के तरीके, कमीशन की व्यवस्था, तौल की प्रथाएँ और शुल्क राज्य-राज्य में और कभी-कभी मंडी-मंडी में अलग होते हैं। इसलिए दो मंडियाँ प्रति क्विंटल एक ही भाव दर्ज करें, फिर भी शुल्क कटने के बाद किसान के हाथ में अलग-अलग रकम आ सकती है।"],
        ],
      },
      {
        heading: ["Reporting differences", "रिपोर्टिंग का फ़र्क"],
        paragraphs: [
          ["Not every trade is reported, and not every market reports every day. Market holidays, late reports and gaps in the government feed mean that a missing record does not prove that no trading happened. When a market has no record for a day, treat the absence as missing information rather than as a price of zero or as proof of a closed market.",
           "हर सौदा दर्ज नहीं होता और हर मंडी रोज़ रिपोर्ट नहीं करती। मंडी की छुट्टियाँ, देर से आई रिपोर्टें और सरकारी फ़ीड में खाली जगहों का मतलब है कि रिकॉर्ड न होना इस बात का सबूत नहीं कि कारोबार ही नहीं हुआ। किसी दिन किसी मंडी का रिकॉर्ड न हो, तो उसे शून्य भाव या मंडी बंद होने का सबूत नहीं, बल्कि अनुपलब्ध जानकारी मानें।"],
        ],
      },
      {
        heading: ["A fair way to compare two mandis", "दो मंडियों की निष्पक्ष तुलना का तरीका"],
        list: [
          ["Choose the same crop and the same variety.", "एक ही फसल और एक ही किस्म चुनें।"],
          ["Use the same date, or the last three to five available days for both markets.", "दोनों मंडियों के लिए एक ही तारीख, या उपलब्ध पिछले तीन से पाँच दिन लें।"],
          ["Compare modal prices and make sure both are in the same unit.", "मॉडल भाव की तुलना करें और देखें कि दोनों एक ही इकाई में हों।"],
          ["Subtract the extra transport cost per quintal for the farther market.", "दूर वाली मंडी के लिए प्रति क्विंटल अतिरिक्त ढुलाई का खर्च घटाएँ।"],
          ["Allow for expected charges and the time lost, then decide.", "अपेक्षित शुल्क और लगने वाले समय का हिसाब लगाएँ, फिर फ़ैसला करें।"],
        ],
        paragraphs: [
          ["Example only: if Mandi A shows Rs 2,400 and Mandi B shows Rs 2,480 per quintal, the Rs 80 difference disappears if reaching Mandi B costs Rs 100 more per quintal in transport.",
           "केवल उदाहरण: अगर मंडी A में ₹2,400 और मंडी B में ₹2,480 प्रति क्विंटल दिखे, तो ₹80 का फ़र्क ख़त्म हो जाता है अगर मंडी B तक पहुँचने में प्रति क्विंटल ₹100 ज़्यादा ढुलाई लगती है।"],
        ],
      },
    ],
    sources: ["agmarknet", "datagov"],
    related: ["reading-mandi-price-reports", "quintal-kg-tonne-price-conversion", "keep-your-own-price-record"],
  },

  /* ------------------------------------------------------------------ 4 */
  {
    slug: "msp-and-mandi-prices",
    title: [
      "MSP and mandi prices: what is the difference?",
      "MSP और मंडी भाव: अंतर क्या है?",
    ],
    description: [
      "What the Minimum Support Price (MSP) is, how it differs from a daily mandi price, why a mandi can trade below or above MSP, and how to use both numbers sensibly.",
      "न्यूनतम समर्थन मूल्य (MSP) क्या है, यह रोज़ के मंडी भाव से कैसे अलग है, मंडी में भाव MSP से नीचे या ऊपर क्यों हो सकता है, और दोनों संख्याओं का समझदारी से उपयोग कैसे करें।",
    ],
    summary: [
      "A clear comparison of MSP and market prices, and where to check official MSP details.",
      "MSP और बाज़ार भाव की साफ़ तुलना, और MSP की आधिकारिक जानकारी कहाँ देखें।",
    ],
    takeaways: [
      ["MSP is announced by the Government of India for notified crops; a mandi price is discovered by trading on the day.",
       "MSP की घोषणा भारत सरकार अधिसूचित फसलों के लिए करती है; मंडी भाव उस दिन के कारोबार से तय होता है।"],
      ["MSP purchase happens through designated agencies and centres, so it is not automatic in every mandi.",
       "MSP पर ख़रीद तय एजेंसियों और केंद्रों के ज़रिए होती है, इसलिए यह हर मंडी में अपने-आप नहीं होती।"],
      ["Always confirm MSP figures and procurement details from official sources.",
       "MSP के आँकड़ों और ख़रीद की जानकारी की पुष्टि हमेशा आधिकारिक स्रोतों से करें।"],
    ],
    sections: [
      {
        heading: ["What MSP is", "MSP क्या है"],
        paragraphs: [
          ["The Minimum Support Price (MSP) is a price announced by the Government of India for a set of notified crops, based on recommendations from the Commission for Agricultural Costs and Prices (CACP). It is intended as a floor price at which designated government agencies purchase those crops under the procurement arrangements in force.",
           "न्यूनतम समर्थन मूल्य (MSP) वह कीमत है जिसकी घोषणा भारत सरकार अधिसूचित फसलों के एक समूह के लिए कृषि लागत एवं मूल्य आयोग (CACP) की सिफ़ारिशों के आधार पर करती है। इसका उद्देश्य एक न्यूनतम आधार कीमत देना है जिस पर तय सरकारी एजेंसियाँ लागू ख़रीद व्यवस्था के तहत ये फसलें ख़रीदती हैं।"],
        ],
      },
      {
        heading: ["What a mandi price is", "मंडी भाव क्या है"],
        paragraphs: [
          ["A mandi price is discovered by trading in a particular market on a particular day. It depends on quality, supply, demand and costs, so for a given crop it can be below, close to or above the MSP.",
           "मंडी भाव किसी एक मंडी में किसी एक दिन के कारोबार से तय होता है। यह गुणवत्ता, आपूर्ति, माँग और लागत पर निर्भर करता है, इसलिए किसी फसल के लिए यह MSP से नीचे, उसके आसपास या ऊपर हो सकता है।"],
        ],
      },
      {
        heading: ["Why the two are not the same thing", "दोनों एक जैसे क्यों नहीं हैं"],
        paragraphs: [
          ["MSP applies to specific crops. Procurement at MSP takes place through designated agencies and centres, usually subject to quality standards, quantity rules and, in many states, advance registration. A farmer who sells in an ordinary mandi sells at the price agreed there. An MSP announcement therefore does not by itself mean that every trade in every mandi will happen at that price.",
           "MSP कुछ तय फसलों पर लागू होता है। MSP पर ख़रीद तय एजेंसियों और केंद्रों के माध्यम से होती है, जिसमें आमतौर पर गुणवत्ता के मानक, मात्रा के नियम और कई राज्यों में पहले से पंजीकरण की शर्तें होती हैं। जो किसान सामान्य मंडी में बेचता है, उसे वही भाव मिलता है जो वहाँ तय हुआ। इसलिए MSP की घोषणा का अपने-आप यह मतलब नहीं कि हर मंडी में हर सौदा उसी भाव पर होगा।"],
        ],
      },
      {
        heading: ["Using both numbers together", "दोनों संख्याओं का एक साथ उपयोग"],
        paragraphs: [
          ["Check the official MSP notification for your crop and marketing season, then compare it with the modal price on the Mandi Prices page for the same crop and a recent date. Use the same unit; MSP is announced per quintal. If the modal price in your mandi is well below the MSP, ask your local agriculture office or the procurement agency whether procurement is open for that crop and where.",
           "अपनी फसल और विपणन सीज़न की आधिकारिक MSP अधिसूचना देखें, फिर उसकी तुलना Mandi Prices पेज पर उसी फसल के हाल की तारीख़ के मॉडल भाव से करें। इकाई एक ही रखें; MSP प्रति क्विंटल घोषित होता है। अगर आपकी मंडी का मॉडल भाव MSP से काफ़ी नीचे हो, तो अपने स्थानीय कृषि कार्यालय या ख़रीद एजेंसी से पूछें कि उस फसल की ख़रीद कहाँ और कब चालू है।"],
        ],
      },
      {
        heading: ["What Rate-GPT does not do", "Rate-GPT क्या नहीं करता"],
        paragraphs: [
          ["Rate-GPT does not publish MSP values or procurement schedules, and it cannot tell you whether procurement is open at your centre. Please confirm MSP figures and procurement details from official government sources, or call the Kisan Call Centre on 1800-180-1551.",
           "Rate-GPT MSP के मान या ख़रीद का कार्यक्रम प्रकाशित नहीं करता और यह नहीं बता सकता कि आपके केंद्र पर ख़रीद चालू है या नहीं। कृपया MSP के आँकड़ों और ख़रीद की जानकारी की पुष्टि आधिकारिक सरकारी स्रोतों से करें, या किसान कॉल सेंटर (1800-180-1551) पर बात करें।"],
        ],
      },
    ],
    sources: ["cacp", "agriwelfare", "agmarknet"],
    related: ["reading-mandi-price-reports", "why-mandi-prices-differ", "keep-your-own-price-record"],
  },

  /* ------------------------------------------------------------------ 5 */
  {
    slug: "reading-weather-before-farm-work",
    title: [
      "Reading a weather forecast before spraying, irrigating or harvesting",
      "छिड़काव, सिंचाई या कटाई से पहले मौसम का पूर्वानुमान कैसे पढ़ें",
    ],
    description: [
      "What temperature, humidity, wind, rain chance and UV mean on a forecast, how to match them to farm tasks, and why local conditions in hills and valleys can differ.",
      "पूर्वानुमान में तापमान, नमी, हवा, बारिश की संभावना और UV का मतलब, उन्हें खेती के कामों से कैसे जोड़ें, और पहाड़ों व घाटियों में स्थानीय हालात अलग क्यों हो सकते हैं।",
    ],
    summary: [
      "How to use a forecast for spraying, irrigation, harvesting and transport, and when to rely on official warnings instead.",
      "छिड़काव, सिंचाई, कटाई और ढुलाई के लिए पूर्वानुमान का उपयोग कैसे करें, और कब आधिकारिक चेतावनियों पर भरोसा करें।",
    ],
    takeaways: [
      ["A rain chance tells you how likely rain is, not how much will fall.",
       "बारिश की संभावना बताती है कि बारिश कितनी मुमकिन है, यह नहीं कि कितनी गिरेगी।"],
      ["Spray in calm, dry periods and follow the product label.",
       "छिड़काव शांत और सूखे समय में करें और उत्पाद के लेबल के निर्देश मानें।"],
      ["Official IMD warnings come first for severe weather.",
       "गंभीर मौसम के लिए IMD की आधिकारिक चेतावनियाँ सबसे पहले मानें।"],
    ],
    sections: [
      {
        heading: ["The numbers on a forecast", "पूर्वानुमान में दिखने वाली संख्याएँ"],
        list: [
          ["Temperature and feels-like temperature: how warm the air is, and how warm it feels once humidity and wind are taken into account.",
           "तापमान और महसूस होने वाला तापमान: हवा कितनी गर्म है, और नमी व हवा को जोड़कर कितनी गर्म महसूस होती है।"],
          ["Humidity: the amount of moisture in the air. High humidity helps many crop diseases spread and slows drying.",
           "नमी: हवा में मौजूद नमी की मात्रा। ज़्यादा नमी कई फसली रोगों के फैलने में मदद करती है और सुखाने की गति घटाती है।"],
          ["Wind speed: how strongly the air moves. It affects spraying, drying and the risk of lodging in tall crops.",
           "हवा की रफ़्तार: हवा कितनी तेज़ चल रही है। यह छिड़काव, सुखाने और ऊँची फसलों के गिरने के ख़तरे को प्रभावित करती है।"],
          ["Rain chance: the likelihood of rain at that place during the forecast period.",
           "बारिश की संभावना: पूर्वानुमान की अवधि में उस जगह बारिश होने की कितनी संभावना है।"],
          ["UV index: the strength of sunlight; a high value means workers need cover and water in the field.",
           "UV इंडेक्स: धूप की तेज़ी; ऊँचा मान होने पर खेत में काम करने वालों को ढकाव और पानी की ज़रूरत होती है।"],
          ["Pressure: a falling trend can come before unsettled weather, but the number alone is not a forecast.",
           "दबाव: गिरता रुझान अस्थिर मौसम से पहले आ सकता है, पर अकेली संख्या पूर्वानुमान नहीं होती।"],
        ],
      },
      {
        heading: ["Rain chance is not rain amount", "बारिश की संभावना बारिश की मात्रा नहीं है"],
        paragraphs: [
          ["A rain chance of 60 per cent means rain is fairly likely at the place during the period; it does not say how much will fall or for how long. Two days with the same percentage can bring a light drizzle or a heavy shower, so also read the weather description and the days around it.",
           "60 प्रतिशत बारिश की संभावना का मतलब है कि उस अवधि में उस जगह बारिश काफ़ी मुमकिन है; यह नहीं बताता कि कितनी और कितनी देर तक गिरेगी। एक ही प्रतिशत वाले दो दिन हल्की फुहार या तेज़ बौछार ला सकते हैं, इसलिए मौसम का विवरण और आसपास के दिन भी देखें।"],
        ],
      },
      {
        heading: ["Matching the forecast to the task", "पूर्वानुमान को काम से जोड़ना"],
        list: [
          ["Spraying: choose a calm, dry period. Strong or gusty wind carries spray away from the crop, and rain soon afterwards can wash it off. Follow the instructions on the product label.",
           "छिड़काव: शांत और सूखा समय चुनें। तेज़ या झोंकेदार हवा दवा को फसल से दूर उड़ा देती है और जल्द बाद की बारिश उसे धो सकती है। उत्पाद के लेबल के निर्देश मानें।"],
          ["Irrigation: if useful rain is likely within a day or two, you may be able to delay irrigation and save water. Check soil moisture before deciding.",
           "सिंचाई: अगर एक-दो दिन में उपयोगी बारिश की संभावना हो, तो सिंचाई टालकर पानी बचाया जा सकता है। फ़ैसले से पहले मिट्टी की नमी जाँचें।"],
          ["Harvesting, threshing and drying: look for several dry days in a row, and keep covers ready or move produce under shelter if rain is forecast.",
           "कटाई, मड़ाई और सुखाई: लगातार कई सूखे दिन देखें, और बारिश का अनुमान हो तो तिरपाल तैयार रखें या उपज को आश्रय में ले जाएँ।"],
          ["Moving fresh produce: heat spoils vegetables and fruit faster, so plan early-morning or evening transport and keep produce shaded and ventilated.",
           "ताज़ी उपज की ढुलाई: गर्मी सब्ज़ियों और फलों को जल्दी ख़राब करती है, इसलिए सुबह जल्दी या शाम को ढुलाई की योजना बनाएँ और उपज को छाया और हवा में रखें।"],
        ],
      },
      {
        heading: ["Hills, valleys and local differences", "पहाड़, घाटियाँ और स्थानीय फ़र्क"],
        paragraphs: [
          ["A forecast is calculated for a grid on the map, so it describes an area rather than your exact field. In hill and valley regions, conditions can change within a few kilometres: a sunny valley floor can sit under cloud a little higher up. Treat the forecast as guidance and combine it with what you can see of the sky and wind.",
           "पूर्वानुमान नक्शे के एक ग्रिड के लिए निकाला जाता है, इसलिए यह आपके ठीक खेत के बजाय एक इलाके का हाल बताता है। पहाड़ी और घाटी वाले इलाकों में कुछ ही किलोमीटर में हालात बदल सकते हैं: धूप वाली घाटी का तल थोड़ा ऊपर बादलों के नीचे हो सकता है। पूर्वानुमान को मार्गदर्शन मानें और आसमान व हवा के अपने अवलोकन के साथ जोड़ें।"],
        ],
      },
      {
        heading: ["Choosing the right place on Rate-GPT", "Rate-GPT पर सही जगह चुनना"],
        paragraphs: [
          ["On the Weather page you can search for a village or town, or use your device location. For a device location the page shows how accurate the position is and the name of the place it found. If it says the position is only approximate, search for your village or town by name so that the forecast belongs to the right place.",
           "Weather पेज पर आप गाँव या शहर खोज सकते हैं या डिवाइस लोकेशन इस्तेमाल कर सकते हैं। डिवाइस लोकेशन के लिए पेज दिखाता है कि लोकेशन कितनी सटीक है और उसे कौन-सी जगह मिली। अगर वह कहे कि लोकेशन सिर्फ़ अनुमानित है, तो अपने गाँव या शहर का नाम खोजें ताकि पूर्वानुमान सही जगह का हो।"],
        ],
      },
      {
        heading: ["Official warnings come first", "आधिकारिक चेतावनियाँ सबसे पहले"],
        paragraphs: [
          ["For heavy rain, storms, heat waves, cold waves or other severe weather, follow the warnings of the India Meteorological Department (IMD) and your district authorities. A general forecast on a website is not a warning service.",
           "भारी बारिश, आँधी-तूफ़ान, लू, शीत लहर या दूसरे गंभीर मौसम के लिए भारत मौसम विज्ञान विभाग (IMD) और अपने ज़िला प्रशासन की चेतावनियाँ मानें। किसी वेबसाइट का सामान्य पूर्वानुमान चेतावनी सेवा नहीं होता।"],
        ],
      },
    ],
    sources: ["imd", "openmeteo", "osm"],
    related: ["how-rate-gpt-gets-its-data", "keep-your-own-price-record", "reading-mandi-price-reports"],
  },

  /* ------------------------------------------------------------------ 6 */
  {
    slug: "keep-your-own-price-record",
    title: [
      "Keep your own price record: a simple method for farmers",
      "अपना भाव रिकॉर्ड रखें: किसानों के लिए आसान तरीका",
    ],
    description: [
      "A simple notebook or phone method to record every sale, compare it with the market record, spot seasonal patterns and negotiate with better evidence.",
      "हर बिक्री दर्ज करने, उसकी तुलना बाज़ार रिकॉर्ड से करने, मौसमी पैटर्न पहचानने और बेहतर सबूत के साथ मोल-भाव करने का आसान कॉपी या फ़ोन वाला तरीका।",
    ],
    summary: [
      "What to write down after each sale and how to use it to sell with more confidence next season.",
      "हर बिक्री के बाद क्या लिखें और अगले सीज़न में ज़्यादा भरोसे से बेचने के लिए उसका उपयोग कैसे करें।",
    ],
    takeaways: [
      ["Write down every sale on the day it happens, including deductions.",
       "हर बिक्री उसी दिन कटौतियों सहित लिख लें।"],
      ["Compare your price with the market record for the same crop, mandi and day.",
       "अपने भाव की तुलना उसी फसल, मंडी और दिन के बाज़ार रिकॉर्ड से करें।"],
      ["Ask for a weighing slip and a written receipt, and keep a photo of both.",
       "तौल पर्ची और लिखित रसीद माँगें और दोनों की फ़ोटो रखें।"],
    ],
    sections: [
      {
        heading: ["Why a personal record helps", "अपना रिकॉर्ड क्यों काम आता है"],
        paragraphs: [
          ["Memory is unreliable after a busy season. A short written record shows what you really received, which buyers paid on time and how your prices changed across months and years. It also gives you calm, factual answers when you negotiate: you can say what you received for the same crop in the same market last season.",
           "व्यस्त सीज़न के बाद याददाश्त भरोसेमंद नहीं रहती। छोटा-सा लिखित रिकॉर्ड दिखाता है कि आपको असल में क्या मिला, किस खरीदार ने समय पर भुगतान किया और महीनों व सालों में आपके भाव कैसे बदले। मोल-भाव के समय यह शांत और तथ्यों पर आधारित जवाब भी देता है: आप बता सकते हैं कि पिछले सीज़न में उसी मंडी में उसी फसल का आपको क्या मिला था।"],
        ],
      },
      {
        heading: ["What to write down", "क्या लिखें"],
        list: [
          ["Date and mandi (or buyer's place).", "तारीख और मंडी (या खरीदार की जगह)।"],
          ["Crop, variety and grade, and the quantity in quintals.", "फसल, किस्म और ग्रेड, और मात्रा क्विंटल में।"],
          ["The price per quintal that you received.", "आपको मिला प्रति क्विंटल भाव।"],
          ["Deductions: commission, weighing, loading, packing and transport.", "कटौतियाँ: कमीशन, तौल, लदाई, पैकिंग और ढुलाई।"],
          ["Buyer or commission agent's name, slip number, and the date and mode of payment.", "खरीदार या कमीशन एजेंट का नाम, पर्ची का नंबर, और भुगतान की तारीख व तरीका।"],
        ],
      },
      {
        heading: ["Compare your sale with the market record", "अपनी बिक्री की तुलना बाज़ार रिकॉर्ड से करें"],
        paragraphs: [
          ["After each sale, look up the same crop, mandi and date on the Mandi Prices page and note the minimum, maximum and modal price next to your own. If your price was far below the modal price, write down why: poor quality, high moisture, a small quantity, or an urgent need for cash. Over a few seasons these notes show which factors cost you the most and what to fix first.",
           "हर बिक्री के बाद Mandi Prices पेज पर वही फसल, मंडी और तारीख़ देखें और अपने भाव के साथ न्यूनतम, अधिकतम और मॉडल भाव लिख लें। अगर आपका भाव मॉडल भाव से काफ़ी नीचे रहा, तो कारण लिखें: कमज़ोर गुणवत्ता, ज़्यादा नमी, कम मात्रा या नकदी की जल्दी। कुछ सीज़न में ये नोट बताएँगे कि किस वजह से सबसे ज़्यादा नुकसान हुआ और पहले क्या सुधारें।"],
        ],
      },
      {
        heading: ["Use the pattern to plan", "पैटर्न से योजना बनाएँ"],
        paragraphs: [
          ["Prices of many crops are lower during the weeks when most farmers harvest and higher when arrivals thin out. Your own records, together with the 15-day history on Rate-GPT, help you see such patterns. Holding produce for a better price only makes sense if it can be stored safely and if the expected gain is larger than the storage cost, the interest on money you are waiting for and any loss from moisture or pests.",
           "कई फसलों के भाव कटाई के उन हफ़्तों में नीचे रहते हैं जब ज़्यादातर किसान उपज लाते हैं, और आवक घटने पर ऊपर जाते हैं। आपके अपने रिकॉर्ड और Rate-GPT के 15 दिन के इतिहास से ऐसे पैटर्न दिखने लगते हैं। बेहतर भाव के लिए उपज रोकना तभी समझदारी है जब उसे सुरक्षित रखा जा सके और अपेक्षित फ़ायदा भंडारण के खर्च, इंतज़ार वाली रकम के ब्याज और नमी या कीटों से होने वाले नुकसान से ज़्यादा हो।"],
        ],
      },
      {
        heading: ["Ask for a proper receipt", "सही रसीद माँगें"],
        paragraphs: [
          ["Ask for the weighing slip and a written receipt that shows the quantity, the rate, each deduction and the payment date. Take a clear photo of both with your phone and keep the paper in a safe place. If a dispute arises later, these documents are your evidence.",
           "तौल पर्ची और ऐसी लिखित रसीद माँगें जिसमें मात्रा, भाव, हर कटौती और भुगतान की तारीख़ दर्ज हो। दोनों की साफ़ फ़ोटो अपने फ़ोन में रखें और काग़ज़ सुरक्षित जगह रखें। आगे कोई विवाद हो तो यही दस्तावेज़ आपके सबूत हैं।"],
        ],
      },
    ],
    sources: ["agmarknet"],
    related: ["reading-mandi-price-reports", "quintal-kg-tonne-price-conversion", "why-mandi-prices-differ"],
  },

  /* ------------------------------------------------------------------ 7 */
  {
    slug: "how-rate-gpt-gets-its-data",
    title: [
      "Where Rate-GPT's data comes from, and what its limits are",
      "Rate-GPT का डेटा कहाँ से आता है और उसकी सीमाएँ क्या हैं",
    ],
    description: [
      "How Rate-GPT collects mandi prices, weather and place names, what arrival date and fetch time mean, how missing or old data is handled, and what the service cannot do.",
      "Rate-GPT मंडी भाव, मौसम और जगह के नाम कैसे लेता है, आवक की तारीख और फ़ेच समय का क्या मतलब है, पुराना या ग़ायब डेटा कैसे संभाला जाता है, और सेवा क्या नहीं कर सकती।",
    ],
    summary: [
      "A transparent explanation of our sources, our checks and our limits.",
      "हमारे स्रोतों, जाँचों और सीमाओं की पारदर्शी व्याख्या।",
    ],
    takeaways: [
      ["Mandi prices come from the Government of India's open data; Rate-GPT never creates or adjusts a price.",
       "मंडी भाव भारत सरकार के ओपन डेटा से आते हैं; Rate-GPT कोई भाव न बनाता है, न बदलता है।"],
      ["The arrival date and the fetch time are different things.",
       "आवक की तारीख और फ़ेच का समय अलग-अलग बातें हैं।"],
      ["Rate-GPT is an independent information tool, not a government service or an adviser.",
       "Rate-GPT एक स्वतंत्र सूचना उपकरण है, सरकारी सेवा या सलाहकार नहीं।"],
    ],
    sections: [
      {
        heading: ["Mandi prices", "मंडी भाव"],
        paragraphs: [
          ["Mandi price records come from the Government of India's Open Government Data platform (data.gov.in) and AGMARKNET, which publish market reports for commodities across India. Rate-GPT requests records when you search, and may refresh them while the page stays open. We show the market, commodity, variety, grade, arrival date, unit and the three prices as the source reported them.",
           "मंडी भाव के रिकॉर्ड भारत सरकार के ओपन गवर्नमेंट डेटा प्लेटफ़ॉर्म (data.gov.in) और AGMARKNET से आते हैं, जो पूरे भारत की उपज के बाज़ार रिपोर्ट प्रकाशित करते हैं। जब आप खोजते हैं तब Rate-GPT रिकॉर्ड माँगता है और पेज खुला रहने पर उन्हें दोबारा ले सकता है। हम मंडी, फसल, किस्म, ग्रेड, आवक की तारीख, इकाई और तीनों भाव वैसे ही दिखाते हैं जैसे स्रोत ने दर्ज किए।"],
        ],
      },
      {
        heading: ["Arrival date and fetch time", "आवक की तारीख और फ़ेच का समय"],
        paragraphs: [
          ["These are different things. The arrival date is the day the market observation refers to. The fetch time is when Rate-GPT last asked the government source. A recent fetch time does not mean that there is a new market observation; the source decides when its records are published.",
           "ये दो अलग बातें हैं। आवक की तारीख वह दिन है जिससे बाज़ार का अवलोकन जुड़ा है। फ़ेच का समय वह है जब Rate-GPT ने आख़िरी बार सरकारी स्रोत से पूछा। हाल का फ़ेच समय यह नहीं बताता कि कोई नया बाज़ार अवलोकन आया है; रिकॉर्ड कब प्रकाशित होंगे, यह स्रोत तय करता है।"],
        ],
      },
      {
        heading: ["Freshness and missing data", "ताज़गी और ग़ायब डेटा"],
        paragraphs: [
          ["Every record shows its arrival date, and a status line on the Mandi Prices page shows when the source dataset was last updated, when Rate-GPT last fetched it, and whether the data is from today or older, so an old record is never presented as today's price. If a market has no record for a day, or the government source cannot be reached, Rate-GPT says so instead of showing an estimate. We never create, fill in or adjust prices, and we never show one market's prices under another market's name.",
           "हर रिकॉर्ड में उसकी आवक की तारीख दिखती है, और Mandi Prices पेज की स्थिति पंक्ति बताती है कि स्रोत डेटासेट आख़िरी बार कब अपडेट हुआ, Rate-GPT ने उसे आख़िरी बार कब लिया और डेटा आज का है या पुराना, ताकि पुराना रिकॉर्ड आज का भाव बनाकर न दिखे। अगर किसी दिन किसी मंडी का रिकॉर्ड न हो या सरकारी स्रोत तक पहुँच न हो, तो Rate-GPT अनुमान दिखाने के बजाय यही बताता है। हम कोई भाव न बनाते हैं, न भरते हैं, न बदलते हैं, और एक मंडी के भाव कभी दूसरी मंडी के नाम से नहीं दिखाते।"],
        ],
      },
      {
        heading: ["The 15-day history", "15 दिन का इतिहास"],
        paragraphs: [
          ["Rate-GPT keeps a short rolling history of the records it has collected so that you can look back over up to 15 days. History builds up day by day; days before collection began cannot be recreated unless the government source provides them.",
           "Rate-GPT अपने इकट्ठा किए रिकॉर्ड का छोटा चलता-फिरता इतिहास रखता है ताकि आप 15 दिन तक पीछे देख सकें। इतिहास दिन-ब-दिन बनता है; संग्रह शुरू होने से पहले के दिन तब तक दोबारा नहीं बनाए जा सकते जब तक सरकारी स्रोत उन्हें उपलब्ध न कराए।"],
        ],
      },
      {
        heading: ["Weather and place names", "मौसम और जगह के नाम"],
        paragraphs: [
          ["Weather forecasts use WeatherAPI.com as the primary provider, with Open-Meteo for Indian place search and fallback forecasts when WeatherAPI.com is unavailable. Place names for a device location come from OpenStreetMap data (© OpenStreetMap contributors). A device location is used only after you tap a button, and Rate-GPT does not save it.",
           "मौसम के पूर्वानुमान के लिए WeatherAPI.com मुख्य प्रदाता है, और Open-Meteo भारतीय स्थान खोज व बैकअप पूर्वानुमान के लिए उपयोग होता है। डिवाइस लोकेशन की जगह के नाम OpenStreetMap डेटा (© OpenStreetMap योगदानकर्ता) से आते हैं। डिवाइस लोकेशन केवल बटन दबाने के बाद इस्तेमाल होती है और Rate-GPT उसे सेव नहीं करता।"],
        ],
      },
      {
        heading: ["The limits of this service", "इस सेवा की सीमाएँ"],
        paragraphs: [
          ["Rate-GPT is an independent information tool. It is not a government website, a mandi authority, a buyer or a seller, and it does not give financial, legal or agricultural advice. Publication delays, corrections and gaps in the source data can affect what you see, so confirm important decisions with your local mandi or the relevant official source.",
           "Rate-GPT एक स्वतंत्र सूचना उपकरण है। यह सरकारी वेबसाइट, मंडी प्राधिकरण, खरीदार या विक्रेता नहीं है और वित्तीय, कानूनी या कृषि सलाह नहीं देता। प्रकाशन में देरी, सुधार और स्रोत डेटा की खाली जगहें आपको दिखने वाली जानकारी को प्रभावित कर सकती हैं, इसलिए कोई भी बड़ा फ़ैसला अपनी स्थानीय मंडी या संबंधित आधिकारिक स्रोत से पुष्टि करके लें।"],
        ],
      },
      {
        heading: ["Report a problem", "समस्या बताएँ"],
        paragraphs: [
          ["If a record looks wrong or a page is not working, tell us through the Contact page with the market, crop, date and, if possible, a screenshot. We use these reports to find and fix problems within our control. Errors in the original government data have to be corrected by the source itself.",
           "अगर कोई रिकॉर्ड ग़लत लगे या कोई पेज न चले, तो Contact पेज के ज़रिए मंडी, फसल, तारीख़ और हो सके तो स्क्रीनशॉट के साथ बताएँ। हम इन रिपोर्टों से अपने नियंत्रण वाली समस्याएँ ढूँढकर ठीक करते हैं। मूल सरकारी डेटा की ग़लतियाँ स्रोत को ही सुधारनी होती हैं।"],
        ],
      },
    ],
    sources: ["datagov", "ogdLicense", "agmarknet", "weatherapi", "openmeteo", "osm"],
    related: ["how-indian-mandi-prices-are-collected", "reading-mandi-price-reports", "reading-historical-price-trends"],
  },

  /* ------------------------------------------------------------------ 8 */
  {
    slug: "how-indian-mandi-prices-are-collected",
    title: [
      "How agricultural market prices are collected in India (APMC, AGMARKNET and OGD)",
      "भारत में कृषि मंडी भाव कैसे इकट्ठा होते हैं (APMC, AGMARKNET और OGD)",
    ],
    description: [
      "Understand the journey of a daily mandi price from physical trading at a regulated agricultural market to AGMARKNET and the Open Government Data platform, including why delays and gaps happen.",
      "नियमित कृषि मंडी में सौदे से लेकर AGMARKNET और Open Government Data प्लेटफ़ॉर्म तक दैनिक मंडी भाव पहुँचने की प्रक्रिया, और देरी या खाली रिकॉर्ड के कारण समझें।",
    ],
    summary: [
      "Step-by-step explanation of how wholesale mandi prices move from local markets into public government datasets.",
      "स्थानीय मंडी से सार्वजनिक सरकारी डेटासेट तक थोक भाव पहुँचने की चरण-दर-चरण जानकारी।",
    ],
    takeaways: [
      ["Published mandi prices start with local market reporting — they are not live electronic ticker feeds.",
       "प्रकाशित मंडी भाव स्थानीय मंडी रिपोर्टिंग से शुरू होते हैं — ये लाइव इलेक्ट्रॉनिक टिकर फ़ीड नहीं होते।"],
      ["AGMARKNET and the OGD daily dataset serve different roles: directory filters and daily observations are kept distinct on Rate-GPT.",
       "AGMARKNET और OGD दैनिक डेटासेट की अलग भूमिकाएँ हैं: Rate-GPT पर निर्देशिका फ़िल्टर और दैनिक भाव रिकॉर्ड अलग रखे जाते हैं।"],
      ["Late uploads, holidays and local data-entry differences explain why a market may be missing on a given day.",
       "देर से अपलोड, छुट्टियाँ और स्थानीय प्रविष्टि के अंतर बताते हैं कि किसी दिन कोई मंडी क्यों गायब हो सकती है।"],
    ],
    sections: [
      {
        heading: ["From farm arrival to a reported trade", "खेत से आवक से दर्ज सौदे तक"],
        paragraphs: [
          ["In a typical regulated wholesale market (often called an APMC mandi or market yard, though rules vary by state), produce arrives in lots, is weighed or inspected, and is sold through auction, tender or negotiated trade. After trading, market staff record summary figures for each commodity, variety and grade — including the lowest price (minimum), the highest price (maximum) and the most common trading price (modal).",
           "एक सामान्य नियमित थोक मंडी (जिसे कई राज्यों में APMC मंडी या मंडी प्रांगण कहा जाता है, हालाँकि नियम राज्य के अनुसार बदलते हैं) में उपज खेपों में आती है, तौल या जाँच होती है और नीलामी, निविदा या मोल-भाव से बिकती है। कारोबार के बाद मंडी कर्मचारी प्रत्येक फसल, किस्म और ग्रेड के लिए न्यूनतम, अधिकतम और सबसे आम सौदे वाला (मॉडल) भाव दर्ज करते हैं।"],
        ],
      },
      {
        heading: ["How AGMARKNET and OGD publish those records", "AGMARKNET और OGD ये रिकॉर्ड कैसे प्रकाशित करते हैं"],
        paragraphs: [
          ["Market-level entries are uploaded to the Government of India's Agricultural Marketing Information Network (AGMARKNET), operated under the Directorate of Marketing and Inspection (DMI), Department of Agriculture & Farmers Welfare. The Open Government Data (OGD) platform (data.gov.in) then exposes daily mandi price records as an open dataset under the Government Open Data License - India.",
           "मंडी-स्तरीय प्रविष्टियाँ भारत सरकार के कृषि एवं किसान कल्याण विभाग के विपणन और निरीक्षण निदेशालय (DMI) के अधीन AGMARKNET पोर्टल पर अपलोड की जाती हैं। इसके बाद Open Government Data (OGD) प्लेटफ़ॉर्म (data.gov.in) दैनिक मंडी भावों को Government Open Data License - India के तहत सार्वजनिक डेटासेट के रूप में उपलब्ध कराता है।"],
          ["On Rate-GPT, AGMARKNET 2.0 public directory lists are used strictly for state, district, market and commodity dropdowns. Price records shown in tables come exclusively from the OGD daily price resource so directory entries are never mistaken for published daily trades.",
           "Rate-GPT पर AGMARKNET 2.0 की सार्वजनिक निर्देशिका का उपयोग केवल राज्य, ज़िला, मंडी और फसल की सूची दिखाने के लिए होता है। तालिका में दिखने वाले भाव केवल OGD दैनिक डेटासेट से लिए जाते हैं ताकि निर्देशिका प्रविष्टि को प्रकाशित सौदा न मान लिया जाए।"],
        ],
      },
      {
        heading: ["Why reports sometimes arrive late or show gaps", "रिपोर्ट देर से क्यों आती है या खाली क्यों होती है"],
        list: [
          ["Market holidays and weekly off days: many mandis close on fixed weekdays or festivals, so no daily report is created.",
           "मंडी अवकाश और साप्ताहिक बंदी: कई मंडियाँ तय दिनों या त्योहारों पर बंद रहती हैं, इसलिए उस दिन रिपोर्ट नहीं बनती।"],
          ["Data-entry delays: staff may finish compiling and uploading numbers after evening closing or on the next morning.",
           "डेटा प्रविष्टि में देरी: कर्मचारी शाम को बंद होने के बाद या अगली सुबह तक आँकड़े अपलोड करते हैं।"],
          ["Spelling and variety differences: the same crop may appear under slightly different variety or grade labels across districts.",
           "वर्तनी और किस्म के अंतर: एक ही फसल अलग ज़िलों में थोड़ी भिन्न किस्म या ग्रेड नाम से दर्ज हो सकती है।"],
          ["Missing unit or price fields: when a source record omits a unit or modal price, Rate-GPT leaves it uncompared instead of guessing.",
           "इकाई या भाव फ़ील्ड का अभाव: यदि स्रोत रिकॉर्ड में इकाई या मॉडल भाव न हो, तो Rate-GPT अनुमान लगाने के बजाय उसकी तुलना नहीं करता।"],
        ],
      },
      {
        heading: ["How to verify a surprising figure", "चौकाने वाले आँकड़े की जाँच कैसे करें"],
        paragraphs: [
          ["If a published price looks much higher or lower than expected, check the Arrival Date, variety, grade and unit first. Look at neighbouring markets for the same crop and date, and confirm with the official AGMARKNET portal or your local mandi office before making any transport or selling decision.",
           "यदि कोई प्रकाशित भाव उम्मीद से बहुत ऊपर या नीचे दिखे, तो पहले आवक की तारीख, किस्म, ग्रेड और इकाई जाँचें। उसी फसल और तारीख के लिए आसपास की मंडियों के भाव देखें, और ढुलाई या बिक्री से पहले आधिकारिक AGMARKNET पोर्टल या स्थानीय मंडी कार्यालय से पुष्टि करें।"],
        ],
      },
    ],
    sources: ["agmarknet", "datagov", "ogdLicense", "agriwelfare"],
    related: ["how-rate-gpt-gets-its-data", "reading-mandi-price-reports", "understanding-mandi-price-fluctuations"],
  },

  /* ------------------------------------------------------------------ 9 */
  {
    slug: "understanding-mandi-price-fluctuations",
    title: [
      "Understanding agricultural market fluctuations and seasonal price cycles",
      "कृषि बाज़ार में उतार-चढ़ाव और मौसमी भाव चक्र को समझना",
    ],
    description: [
      "Why Indian crop prices move up and down across days, weeks and harvest seasons — supply surges, storage life, demand shifts, weather disruptions and transport costs explained plainly.",
      "भारत में फसल के भाव दिनों, हफ़्तों और कटाई के मौसम के साथ ऊपर-नीचे क्यों होते हैं — आवक, भंडारण क्षमता, माँग, मौसम और ढुलाई लागत की आसान व्याख्या।",
    ],
    summary: [
      "The everyday forces that push wholesale crop prices up or down — without speculation or price predictions.",
      "वे वास्तविक कारण जो थोक फसल भावों को ऊपर या नीचे ले जाते हैं — बिना अटकलों या भविष्यवाणियों के।",
    ],
    takeaways: [
      ["Short-term swings often reflect daily arrivals, rain or road disruptions rather than a permanent trend.",
       "कम समय के उतार-चढ़ाव अक्सर स्थायी रुझान के बजाय रोज़ की आवक, बारिश या सड़क बाधाओं के कारण होते हैं।"],
      ["Perishable crops move more sharply than storable grains and pulses because sellers cannot easily wait.",
       "जल्दी खराब होने वाली फसलों में अनाज और दालों की तुलना में ज़्यादा तेज़ उतार-चढ़ाव दिखता है।"],
      ["No website can reliably predict what next week's mandi price will be.",
       "कोई भी वेबसाइट अगले हफ़्ते के मंडी भाव का पक्का पूर्वानुमान नहीं लगा सकती।"],
    ],
    sections: [
      {
        heading: ["Harvest surges and lean periods", "कटाई के समय ज़्यादा आवक और कम आवक का दौर"],
        paragraphs: [
          ["When many farms in the same district harvest a crop during the same few weeks, large quantities reach local mandis together. That surge in supply can temporarily pull wholesale prices down. Months later, when farm stocks thin out and buyers draw from stored supply, prices can firm up — though storage losses, financing costs and imports or new harvests from other states also play a role.",
           "जब एक ही ज़िले के बहुत से किसान कुछ ही हफ़्तों में एक जैसी फसल काटते हैं, तो मंडियों में एक साथ बड़ी आवक आती है। इससे अस्थायी रूप से थोक भाव नीचे जा सकते हैं। कुछ महीनों बाद जब आवक घटती है और भंडार से माल आता है, तो भाव मज़बूत हो सकते हैं — हालाँकि भंडारण खर्च, नमी/क्षति, ब्याज और अन्य राज्यों से आवक भी बड़ा असर डालते हैं।"],
        ],
      },
      {
        heading: ["Perishable vs. storable crops", "जल्दी खराब होने वाली बनाम भंडारण योग्य फसलें"],
        paragraphs: [
          ["Leafy vegetables, tomatoes, fresh fruit and other perishable produce must move quickly to buyers. Even one extra day of hot weather, a sudden glut or a delayed truck can swing prices sharply in a single week. Dry grains, oilseeds and pulses can generally be stored longer when properly dried and kept pest-free, which usually makes day-to-day swings gentler.",
           "पत्तेदार सब्ज़ियाँ, टमाटर, ताज़ा फल और अन्य जल्दी खराब होने वाली उपज को तेज़ी से बेचना ज़रूरी होता है। गर्मी बढ़ने, अचानक ज़्यादा आवक या वाहन में देरी से एक ही हफ़्ते में भाव तेज़ी से बदल सकते हैं। सूखे अनाज, तिलहन और दालों को सही सुखाई और कीट-सुरक्षा के साथ ज़्यादा समय तक रखा जा सकता है, इसलिए उनमें रोज़ाना का उतार-चढ़ाव सामान्यतः कम तीव्र होता है।"],
        ],
      },
      {
        heading: ["Demand shifts and disruptions", "माँग में बदलाव और अचानक बाधाएँ"],
        list: [
          ["Festivals and wedding seasons: household and catering demand temporarily lifts specific vegetables, fruits, dry fruits and spices.",
           "त्योहार और शादी का मौसम: घरेलू और समारोहों की माँग कुछ खास सब्ज़ियों, फलों, मेवों और मसालों के भाव को सहारा देती है।"],
          ["Weather in growing or consuming regions: unseasonal rain, hail or heat can affect both harvest quality and the ability to transport lots.",
           "मौसम का असर: बेमौसम बारिश, ओलावृष्टि या लू फसल की गुणवत्ता और ढुलाई दोनों को प्रभावित कर सकते हैं।"],
          ["Road, fuel and labour costs: higher freight expenses increase the gap between what city consumers pay and what rural mandis offer.",
           "सड़क, ईंधन और मज़दूरी लागत: ढुलाई महँगी होने से शहर के खुदरा दाम और ग्रामीण मंडी भाव के बीच का अंतर बढ़ सकता है।"],
        ],
      },
      {
        heading: ["Why forecasts should be treated cautiously", "भविष्यवाणियों को सावधानी से क्यों देखें"],
        paragraphs: [
          ["Because local weather, arrivals from neighbouring states, policy updates and buyer cash flow change quickly, past movements never guarantee future prices. Instead of relying on guaranteed-price claims, track recent reported observations alongside your own storage costs and local market feedback.",
           "स्थानीय मौसम, पड़ोसी राज्यों से आवक, सरकारी नीति बदलाव और खरीदारों की नकदी स्थिति तेज़ी से बदलती रहती है, इसलिए पिछले उतार-चढ़ाव भविष्य के भाव की गारंटी नहीं देते। पक्के भाव के दावों के बजाय हालिया दर्ज रिकॉर्ड, अपने भंडारण खर्च और स्थानीय मंडी की जानकारी को साथ मिलाकर देखें।"],
        ],
      },
    ],
    sources: ["agmarknet", "datagov", "agriwelfare"],
    related: ["reading-historical-price-trends", "why-mandi-prices-differ", "keep-your-own-price-record"],
  },

  /* ------------------------------------------------------------------ 10 */
  {
    slug: "reading-historical-price-trends",
    title: [
      "How to read historical mandi price trends without false signals",
      "गलत निष्कर्ष निकाले बिना ऐतिहासिक मंडी भाव रुझान कैसे पढ़ें",
    ],
    description: [
      "A practical checklist for interpreting multi-day mandi price history: matching variety and unit, reading the min–max spread, handling missing days and knowing the limits of a 15-day window.",
      "कई दिनों के मंडी भाव इतिहास को सही पढ़ने की व्यावहारिक जाँच सूची: किस्म और इकाई मिलान, न्यूनतम-अधिकतम अंतर, छूटे हुए दिन और 15 दिन की अवधि की सीमाएँ।",
    ],
    summary: [
      "Practical checks that stop a single unusual day or mixed-variety record from looking like a real price trend.",
      "वे व्यावहारिक जाँचें जो एक असामान्य दिन या मिली-जुली किस्म के रिकॉर्ड को असली रुझान समझने से बचाती हैं।",
    ],
    takeaways: [
      ["Always track the same mandi, crop, variety, grade and unit across dates.",
       "तारीखों की तुलना करते समय हमेशा वही मंडी, फसल, किस्म, ग्रेड और इकाई रखें।"],
      ["A missing day in a price table means no observation was published — never plot it as zero or a straight drop.",
       "भाव तालिका में छूटे हुए दिन का अर्थ है कि रिकॉर्ड प्रकाशित नहीं हुआ — उसे शून्य या गिरावट न मानें।"],
      ["A 15-day window shows short-term direction only; it is not enough to judge a full crop season.",
       "15 दिन की अवधि केवल अल्पकालिक दिशा दिखाती है; यह पूरे सीज़न के आकलन के लिए पर्याप्त नहीं है।"],
    ],
    sections: [
      {
        heading: ["Match the exact product before comparing dates", "तारीखें मिलाने से पहले ठीक एक जैसी उपज चुनें"],
        paragraphs: [
          ["One of the most common mistakes in reading price history is comparing Monday's ordinary-grade lot with Thursday's premium variety. The jump looks like a market rally even though the market stayed flat. Check the variety, grade and unit columns before concluding that a price moved up or down.",
           "भाव इतिहास पढ़ने में सबसे आम गलती सोमवार की साधारण ग्रेड खेप की तुलना गुरुवार की प्रीमियम किस्म से करना है। इसमें बाज़ार स्थिर होने पर भी उछाल दिख सकता है। कोई निष्कर्ष निकालने से पहले किस्म, ग्रेड और इकाई के कॉलम ज़रूर मिलाएँ।"],
        ],
      },
      {
        heading: ["Look at the min–max spread alongside the modal price", "मॉडल भाव के साथ न्यूनतम-अधिकतम अंतर देखें"],
        paragraphs: [
          ["Example only, not a real record: if a commodity's modal price sits at Rs 2,100 per quintal on two different dates, but the min–max range widens from Rs 2,000–2,200 to Rs 1,700–2,500, the market is seeing a much wider spread in quality or bargaining. Reading only the modal figure hides that growing variation.",
           "केवल उदाहरण, असली रिकॉर्ड नहीं: यदि किसी फसल का मॉडल भाव दो अलग तारीखों पर ₹2,100 प्रति क्विंटल रहे, लेकिन न्यूनतम-अधिकतम सीमा ₹2,000–2,200 से बढ़कर ₹1,700–2,500 हो जाए, तो इसका मतलब है कि गुणवत्ता या मोल-भाव में काफ़ी अधिक अंतर आ रहा है। केवल मॉडल संख्या देखने से यह बदलाव छिप जाता है।"],
        ],
      },
      {
        heading: ["Spot single-day outliers and small sample sizes", "एक दिन के असामान्य आँकड़े और छोटे डेटा को पहचानें"],
        list: [
          ["One high day does not make a trend: check whether the higher modal price held across several reporting days.",
           "एक दिन का ऊँचा भाव रुझान नहीं होता: देखें कि क्या वह भाव कई रिपोर्टिंग दिनों तक बना रहा।"],
          ["Missing days create gaps: holidays or upload delays can leave only two or three points inside a week.",
           "छूटे दिन अंतराल बनाते हैं: छुट्टियों या देरी से एक हफ़्ते में केवल दो या तीन रिकॉर्ड मिल सकते हैं।"],
          ["Check date labels carefully: Rate-GPT shows each observation's own Arrival Date, never interpolating missing dates.",
           "तारीख लेबल ध्यान से देखें: Rate-GPT हर रिकॉर्ड की अपनी आवक तारीख दिखाता है और छूटी तारीखों को कभी खुद से नहीं भरता।"],
        ],
      },
      {
        heading: ["Short windows vs. your multi-season notebook", "छोटी अवधि बनाम आपके अपने सीज़न रिकॉर्ड"],
        paragraphs: [
          ["Rate-GPT's rolling history feature is capped at 15 days when historical snapshot storage is enabled. Use it to verify short-term changes — such as whether prices softened this week compared with last week — and pair it with your own multi-season sales notebook to understand how your crop typically behaves year after year.",
           "ऐतिहासिक स्नैपशॉट भंडारण सक्रिय होने पर Rate-GPT का रोलिंग इतिहास 15 दिनों तक सीमित है। इसका उपयोग हाल के बदलाव देखने के लिए करें — जैसे पिछले हफ़्ते की तुलना में इस हफ़्ते भाव नरम हुए या नहीं — और सालाना व्यवहार समझने के लिए इसे अपनी खुद की बिक्री डायरी के साथ जोड़कर देखें।"],
        ],
      },
    ],
    sources: ["agmarknet", "datagov"],
    related: ["understanding-mandi-price-fluctuations", "keep-your-own-price-record", "reading-mandi-price-reports"],
  },

  /* ------------------------------------------------------------------ 11 */
  {
    slug: "understanding-agmarknet-data",
    title: [
      "Understanding AGMARKNET and OGD mandi data: what it includes and what it does not",
      "AGMARKNET और OGD मंडी डेटा को समझें: इसमें क्या शामिल है और क्या नहीं",
    ],
    description: [
      "How the Government of India's Open Government Data (OGD) mandi price resource relates to AGMARKNET, why directory lists are not price feeds, and why two sites quoting the same feed are not independent confirmation.",
      "भारत सरकार का Open Government Data (OGD) मंडी भाव संसाधन AGMARKNET से कैसे जुड़ा है, डायरेक्टरी सूची भाव फ़ीड क्यों नहीं है, और एक ही फ़ीड दिखाने वाली दो वेबसाइटें स्वतंत्र पुष्टि क्यों नहीं मानी जातीं।",
    ],
    summary: [
      "What AGMARKNET and data.gov.in publish, how shared data lineage works, and how to avoid misreading directory entries as live trades.",
      "AGMARKNET और data.gov.in क्या प्रकाशित करते हैं, साझा डेटा स्रोत का अर्थ क्या है, और डायरेक्टरी प्रविष्टि को लाइव सौदा समझने से कैसे बचें।",
    ],
    takeaways: [
      ["On Rate-GPT, the OGD daily mandi resource supplies price observations, while AGMARKNET 2.0 supplies location and crop directory filters only.",
       "Rate-GPT पर OGD दैनिक मंडी संसाधन भाव रिकॉर्ड देता है, जबकि AGMARKNET 2.0 केवल स्थान और फसल की डायरेक्टरी सूची देता है।"],
      ["Multiple apps showing the same AGMARKNET/OGD figure share one upstream source; seeing the same number twice is not independent verification.",
       "एक ही AGMARKNET/OGD संख्या दिखाने वाले कई ऐप एक ही मूल स्रोत पर निर्भर हैं; दो जगह एक ही आँकड़ा दिखना स्वतंत्र सत्यापन नहीं है।"],
      ["All government datasets remain governed by their official source metadata and the Government Open Data License - India (GODL-India).",
       "सभी सरकारी डेटासेट अपने आधिकारिक स्रोत मेटाडेटा और Government Open Data License - India (GODL-India) के अधीन रहते हैं।"],
    ],
    sections: [
      {
        heading: ["Two different public resources", "दो अलग सार्वजनिक संसाधन"],
        paragraphs: [
          ["India's public agricultural market ecosystem publishes separate kinds of information. The Open Government Data (OGD) Platform India resource titled “Current Daily Price of Various Commodities from Various Markets (Mandi)” (resource ID 9ef84268-d588-465a-a308-a864a43d0070) provides daily reported price records: minimum, maximum and modal prices alongside commodity, variety, grade, market and arrival date.",
           "भारत का सार्वजनिक कृषि बाज़ार तंत्र अलग-अलग प्रकार की जानकारी प्रकाशित करता है। Open Government Data (OGD) Platform India का “Current Daily Price of Various Commodities from Various Markets (Mandi)” संसाधन (ID: 9ef84268-d588-465a-a308-a864a43d0070) दैनिक दर्ज भाव रिकॉर्ड देता है: न्यूनतम, अधिकतम और मॉडल भाव, साथ में फसल, किस्म, ग्रेड, मंडी और आवक की तारीख।"],
          ["Separately, the AGMARKNET 2.0 directory lists states, districts, markets and commodities for selector menus. Listing a market inside a directory does not guarantee that the market reported a price on any particular date.",
           "इसके अलग, AGMARKNET 2.0 डायरेक्टरी में फ़िल्टर मेनू के लिए राज्यों, ज़िलों, मंडियों और फसलों के नाम होते हैं। किसी मंडी का नाम डायरेक्टरी में होना इस बात की गारंटी नहीं देता कि उस दिन वहाँ का कोई भाव रिकॉर्ड प्रकाशित हुआ है।"],
        ],
      },
      {
        heading: ["Why shared lineage matters", "साझा मूल स्रोत क्यों मायने रखता है"],
        paragraphs: [
          ["Many Indian websites, research notebooks and mobile apps read from the same AGMARKNET or OGD daily report. If a mandi uploaded a late entry, typed a decimal incorrectly or skipped a holiday, every downstream website displaying that resource will show the exact same error or gap.",
           "भारत की कई वेबसाइटें, शोध परियोजनाएँ और मोबाइल ऐप एक ही AGMARKNET या OGD दैनिक रिपोर्ट से डेटा लेते हैं। यदि किसी मंडी ने देरी से प्रविष्टि भेजी, कोई अंक गलत टाइप किया या छुट्टी के कारण रिकॉर्ड नहीं भेजा, तो उसी स्रोत से डेटा दिखाने वाली हर वेबसाइट पर वही त्रुटि या कमी दिखेगी।"],
          ["When checking whether an unusual price is genuine, compare it with a local mandi receipt, an agriculture officer or the market committee itself rather than checking a second website that mirrors the same dataset.",
           "किसी असामान्य भाव की पुष्टि करने के लिए उसी डेटासेट की नकल दिखाने वाली दूसरी वेबसाइट देखने के बजाय स्थानीय मंडी पर्ची, कृषि अधिकारी या मंडी समिति से पूछताछ करें।"],
        ],
      },
      {
        heading: ["Attribution and licence", "स्रोत श्रेय और लाइसेंस"],
        paragraphs: [
          ["The daily mandi price dataset is published by the Ministry of Agriculture and Farmers Welfare, Department of Agriculture and Farmers Welfare (Directorate of Marketing and Inspection) under the Government Open Data License - India (GODL-India). GODL-India allows lawful reuse with clear source attribution, and does not imply government endorsement of independent platforms like Rate-GPT.",
           "दैनिक मंडी भाव डेटासेट कृषि एवं किसान कल्याण मंत्रालय, कृषि एवं किसान कल्याण विभाग (विपणन और निरीक्षण निदेशालय) द्वारा Government Open Data License - India (GODL-India) के अंतर्गत प्रकाशित किया जाता है। यह लाइसेंस स्पष्ट स्रोत श्रेय के साथ वैध उपयोग की अनुमति देता है, लेकिन इसका अर्थ Rate-GPT जैसे स्वतंत्र प्लेटफ़ॉर्म का सरकारी अनुमोदन नहीं है।"],
        ],
      },
      {
        heading: ["Key takeaways before relying on public data", "सार्वजनिक डेटा पर भरोसा करने से पहले मुख्य बातें"],
        list: [
          ["Verify dataset origin: Rate-GPT shows the official dataset name, resource ID and GODL-India licence link on the Data Sources page.",
           "डेटासेट का मूल जाँचें: Rate-GPT डेटा स्रोत पेज पर आधिकारिक नाम, संसाधन ID और GODL-India लाइसेंस लिंक दिखाता है।"],
          ["Treat directory lists and price feeds separately: a market appearing in a dropdown means it is known to the directory, not that it traded today.",
           "डायरेक्टरी और भाव फ़ीड को अलग समझें: ड्रॉपडाउन में मंडी दिखने का मतलब केवल यह है कि वह डायरेक्टरी में दर्ज है, यह नहीं कि आज वहाँ कारोबार हुआ।"],
          ["Keep independent status clear: Rate-GPT explains and organises public data; it is not an official government portal.",
           "स्वतंत्र स्थिति स्पष्ट रखें: Rate-GPT सार्वजनिक डेटा को सरल बनाकर दिखाता है; यह आधिकारिक सरकारी पोर्टल नहीं है।"],
        ],
      },
    ],
    sources: ["agmarknet", "datagov", "ogdLicense", "agriwelfare"],
    related: ["how-rate-gpt-gets-its-data", "how-indian-mandi-prices-are-collected", "understanding-market-arrivals-and-data-limits"],
  },

  /* ------------------------------------------------------------------ 12 */
  {
    slug: "understanding-market-arrivals-and-data-limits",
    title: [
      "Market arrival dates, missing records and data limitations explained",
      "मंडी आवक तारीख, अनुपस्थित रिकॉर्ड और डेटा सीमाओं की समझ",
    ],
    description: [
      "Why arrival date differs from fetch time, what missing days mean, why omitted price units block safe comparisons, and how to handle partial government market records carefully.",
      "आवक तारीख और फ़ेच समय में अंतर क्या है, छूटे दिनों का क्या अर्थ होता है, इकाई न मिलने पर तुलना क्यों रोकी जाती है, और अधूरे सरकारी रिकॉर्ड को सावधानी से कैसे पढ़ें।",
    ],
    summary: [
      "Practical checks for arrival dates, missing rows, omitted units and partial reporting in Indian mandi datasets.",
      "भारतीय मंडी डेटासेट में आवक तारीख, छूटी पंक्तियों, गायब इकाइयों और अधूरी रिपोर्टिंग की व्यावहारिक जाँच।",
    ],
    takeaways: [
      ["The Arrival Date belongs to the market report; the fetch timestamp only shows when Rate-GPT queried the API.",
       "आवक तारीख बाज़ार रिपोर्ट की तारीख है; फ़ेच समय केवल यह बताता है कि Rate-GPT ने API से कब पूछताछ की।"],
      ["A missing row means no record was published in that feed — it does not mean the price was zero or the market was closed.",
       "किसी पंक्ति का न होना मतलब उस फ़ीड में रिकॉर्ड प्रकाशित नहीं हुआ — इसका अर्थ शून्य भाव या मंडी बंद होना नहीं है।"],
      ["If the source omits the unit for a record, Rate-GPT refuses to invent one or rank markets using mixed units.",
       "यदि स्रोत किसी रिकॉर्ड की इकाई नहीं देता, तो Rate-GPT न तो अपनी ओर से इकाई जोड़ता है और न ही गलत रैंकिंग करता है।"],
    ],
    sections: [
      {
        heading: ["Arrival date vs. fetch timestamp", "आवक तारीख बनाम फ़ेच समय"],
        paragraphs: [
          ["Every price record returned by the OGD mandi resource carries an Arrival Date describing when the reported market arrival occurred. Separately, Rate-GPT displays when the request was retrieved from the API. A fresh fetch timestamp taken this morning does not turn a three-day-old Arrival Date into today's live rate.",
           "OGD मंडी संसाधन से मिलने वाले हर भाव रिकॉर्ड पर एक आवक तारीख होती है जो बताती है कि रिपोर्ट की गई आवक किस दिन की है। इसके अलग, Rate-GPT यह दिखाता है कि API से जानकारी कब मँगाई गई। आज सुबह का ताज़ा फ़ेच समय तीन दिन पुरानी आवक तारीख को आज का लाइव भाव नहीं बना देता।"],
        ],
      },
      {
        heading: ["Why records are sometimes missing", "रिकॉर्ड कभी-कभी क्यों नहीं मिलते"],
        list: [
          ["Weekly closures and public holidays: many mandis pause auctions on specific days of the week or during local festivals.",
           "साप्ताहिक अवकाश और त्योहार: कई मंडियाँ सप्ताह के तय दिन या स्थानीय त्योहारों पर नीलामी बंद रखती हैं।"],
          ["Delayed data entry: market staff may submit auction summaries later in the day or the following morning.",
           "देरी से डेटा प्रविष्टि: मंडी कर्मचारी नीलामी का सारांश देर शाम या अगली सुबह दर्ज कर सकते हैं।"],
          ["Temporary feed outages: public APIs occasionally time out, return partial pages or skip individual districts.",
           "अस्थायी तकनीकी बाधा: सार्वजनिक API कभी-कभी धीमे पड़ जाते हैं, अधूरे पेज देते हैं या किसी ज़िले को छोड़ देते हैं।"],
          ["Unreported private trades: direct farm-gate purchases outside regulated market yards do not appear in daily mandi reports.",
           "निजी सौदे दर्ज न होना: मंडी परिसर के बाहर सीधे खेत से हुए सौदे दैनिक मंडी रिपोर्ट में शामिल नहीं होते।"],
        ],
      },
      {
        heading: ["Missing units and why comparisons stop", "गायब इकाइयाँ और तुलना क्यों रोकी जाती है"],
        paragraphs: [
          ["Most wholesale grain and pulse observations are published per quintal, while some fruits, flowers or coconuts use other units. Occasionally an upstream API response omits the unit field entirely. Rather than guessing “per quintal”, Rate-GPT displays that the unit was not provided by the source and skips cross-market modal price rankings and spread summaries for those records.",
           "ज़्यादातर अनाज और दालों के थोक भाव प्रति क्विंटल में प्रकाशित होते हैं, जबकि कुछ फल, फूल या नारियल अलग इकाइयों में हो सकते हैं। कभी-कभी API उत्तर में इकाई फ़ील्ड बिल्कुल नहीं आती। अपनी ओर से 'प्रति क्विंटल' मान लेने के बजाय, Rate-GPT स्पष्ट लिखता है कि स्रोत ने इकाई नहीं दी है और ऐसे रिकॉर्ड के लिए क्रॉस-मंडी रैंकिंग व अंतर सारांश छोड़ देता है।"],
        ],
      },
      {
        heading: ["Example of reading a gap honestly", "डेटा अंतराल को ईमानदारी से पढ़ने का उदाहरण"],
        paragraphs: [
          ["Example only, not a real record: suppose District X shows onion prices on Monday and Thursday, with nothing on Tuesday or Wednesday. You should not fill the empty days with Monday's price or draw a straight line pretending trading stayed flat. Simply note that two observations were published across four days and confirm current rates locally before arranging transport.",
           "केवल उदाहरण, असली रिकॉर्ड नहीं: मान लें ज़िला X में प्याज़ का भाव सोमवार और गुरुवार को दिखता है, जबकि मंगलवार और बुधवार को कुछ नहीं। खाली दिनों को सोमवार के भाव से नहीं भरना चाहिए और न ही सीधी रेखा खींचकर मान लेना चाहिए कि बाज़ार स्थिर रहा। बस यह दर्ज करें कि चार दिनों में दो रिकॉर्ड प्रकाशित हुए और ढुलाई तय करने से पहले स्थानीय मंडी से ताज़ा भाव की पुष्टि करें।"],
        ],
      },
    ],
    sources: ["datagov", "agmarknet", "ogdLicense"],
    related: ["reading-mandi-price-reports", "reading-historical-price-trends", "understanding-agmarknet-data"],
  },
];
