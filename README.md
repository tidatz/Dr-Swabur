# Dr Swabur · System Builder

Jukwaa la Kiswahili la makala, kozi za video na miadi ya ushauri. Node.js 24, Express, SQLite, Inter na Lucide. Seva moja inahudumia tovuti na API. Huhitaji hatua ya kujenga frontend.

## Anza kwenye kompyuta yako

Tumia Node.js 24 na terminal ya Bash. Hifadhi nenosiri litakaloonyeshwa na amri ya mwisho kwa matumizi ya admin. Usilitume GitHub.

```sh
git clone https://github.com/tidatz/Dr-Swabur.git
cd Dr-Swabur
npm ci
umask 077
cp -n .env.example .env
node --input-type=module -e "import fs from 'node:fs'; import {randomBytes} from 'node:crypto'; const p=randomBytes(24).toString('hex'); const s=fs.readFileSync('.env','utf8'); if(/^ADMIN_PASSWORD=$/m.test(s)){fs.writeFileSync('.env',s.replace(/^ADMIN_PASSWORD=$/m,'ADMIN_PASSWORD='+p)); console.log(p)}"
npm start
```

Fungua [tovuti](http://localhost:3000) na [admin](http://localhost:3000/admin). Tumia kivinjari tofauti au dirisha la faragha kumjaribu mnunuzi. Admin anaweza kuona maudhui yaliyofungwa. Tumia anwani sawa kabisa na `PUBLIC_URL` bila slash mwishoni.

## Matumizi

1. **Mipangilio** — pakia picha ya wasifu na badili jina, cheo na kitufe cha miadi. Ongeza menyu kuu na mada zake. Mishale hubadili mpangilio, jicho huficha kwenye orodha. Hifadhi mabadiliko. Ficha kwenye menyu ikiwa kiungo kitumike moja kwa moja. Rudisha makala kwenye rasimu ili kuondoa kwenye mauzo. Hamisha maudhui kabla ya kufuta mada.
2. **Makala** — andika kichwa, utangulizi wa bure na maudhui. Bei sifuri ni bure. Picha ya jalada ni ya umma. Video ya makala ya kulipia na mwili wake hutolewa kwa mnunuzi pekee au admin. Hakiki kabla ya kuchapisha.
3. **Picha na video** — pakia JPG, PNG, MP4 au PDF hadi MB 500 kwa faili. Tumia MP4 inayochezwa na kivinjari. Faili huhifadhiwa nje ya public. Usitumie nakala moja ya video au PDF kwa somo la bure na lile la kulipia.
4. **Kozi** — panga masomo kwa mishale. Weka video, zoezi na PDF ya kila somo. Maelezo na video kwenye sehemu ya utangulizi wa kozi ni za umma. Kozi ya mfano ina mazoezi ya maandishi na picha tu. Pakia video zako kabla ya uzinduzi.
5. **Bei** — badili bei za makala, kozi na ushauri wa dakika 30 au 60. Oda inatunza bei ya wakati wa kununua.
6. **Miadi** — kwenye Panga muda wa kazi ongeza muda mmoja mmoja kwa saa za Afrika Mashariki na kiungo halisi cha Google Meet cha kila kikao. Tumia kiungo tofauti kwa kila mteja. Bila muda wazi msomaji hawezi kuweka miadi. Badili muda kwenda nafasi tupu ya urefu sawa. Kumbusho hutumwa unapobonyeza kitufe. Miadi inaonyesha hali ya kila ujumbe.
7. **Mapato** — chagua mwezi na huduma. Pakua CSV ya mauzo yaliyolipiwa. Jumla ni ghafi kabla ya ada. DASHIBODI inaanza na sifuri. Hakuna takwimu za kubuni.
8. **Msomaji** — hakuna akaunti ya lazima. Kuki ya kivinjari cha ununuzi huunganisha malipo na ufikiaji kwa siku 365. Futa kuki au badili kifaa na ufikiaji hautahamia wenyewe. Alamisho, mazoezi na hatua za masomo hukaa kwenye kifaa. Hifadhi risiti na kiungo cha oda.

## Malipo na ujumbe

Faili `.env.example` lina majina ya mipangilio pekee. Tumia environment variables za siri kwenye seva. Anzisha tena baada ya kubadilisha. Hakuna ujumbe wala fedha halisi katika `PAYMENT_MODE=demo`. Usitumie data za wateja halisi katika demo.

- `PAYMENT_MODE=disabled` huzuia malipo. `demo` inaruhusiwa katika maendeleo pekee. `zenopay` hutuma ombi la kulipa. Sanidi `ZENO_API_KEY`, `SALES_EMAIL` kwa oda zisizo na barua pepe na `PUBLIC_URL` ya HTTPS. Hakiki na mtoa huduma kama anaruhusu bei ndogo na barua pepe ya biashara kwa oda za wasomaji.
- API hutuma `POST /api/webhook` kama callback ya ZenoPay. Inakagua x-api-key kisha inauliza hali ya oda kutoka kwa mtoa huduma. Pia hukagua kwa vipindi. Ufikiaji hutolewa tu kwa COMPLETED yenye order_id na kiasi vinavyolingana. Mtandao kwenye fomu ni chaguo la mteja. Namba hutumika kuanzisha malipo. Hakuna PIN inayopokelewa na tovuti.
- Oda inayosubiri huzuia mtu mwingine kuchukua nafasi hiyo. Demo huachia baada ya dakika 15. Ikiwa mtoa huduma hajatoa hali ya mwisho kwenye malipo halisi, hakiki kwenye dashibodi yake kabla ya kuingilia rekodi. Hakuna marejesho ya moja kwa moja.
- SMS hutumwa kwa mnunuzi na `ADMIN_PHONE` katika mfumo 2557XXXXXXXX. Kwa Beem, weka `SMS_PROVIDER=beem`, `SMS_KEY`, `SMS_SECRET` na `SMS_SENDER` iliyoidhinishwa. Kwa mtoa huduma tofauti, `SMS_PROVIDER=custom` hutuma HTTPS POST kwa `SMS_URL` kwa Bearer `SMS_KEY` na JSON yenye `sender_id`, `to` na `message`. Mtoa huduma mwenye muundo tofauti anahitaji kubadili `sms()` katika services.js. Thibitisha kwanza na kampuni iliyosajili Sender ID yako.
- `SMTP_URL` na `MAIL_FROM` hutumika kwa barua pepe ya miadi. Arifa huhifadhiwa kwenye SQLite na kujaribiwa hadi mara sita. Hali ya sent inaonyesha kupokelewa na API au SMTP. Haihakikishi ujumbe umefika kwenye simu.
- [ZenoPay Mobile Money](https://docs.zenopay.net/mobile-payment/) · [Order status](https://docs.zenopay.net/order-status/) · [Beem SMS](https://beem.africa/thinksms/)

## Kupeleka kwenye seva

Tumia mazingira mapya tofauti na demo. Weka `NODE_ENV=production`, `ADMIN_PASSWORD` ndefu ya kipekee, `PUBLIC_URL=https://...` na `PAYMENT_MODE=disabled` hadi majaribio ya mtoa huduma. Maudhui ya mfano yataanza kama rasimu kwenye hifadhidata mpya ya production. Kagua kila somo kabla ya kulichapisha. Usipandishe faili ya .env ya demo.

```sh
docker build -t dr-swabur .
docker run -d --restart unless-stopped --name dr-swabur --env-file /etc/dr-swabur.env -p 127.0.0.1:3000:3000 -v dr-swabur-data:/data dr-swabur
```

Kwa Docker weka `HOST=0.0.0.0` na `DATA_DIR=/data`. Weka reverse proxy ya HTTPS mbele ya port 3000. Ruhusu upload ya MB 500 pamoja na nafasi ya multipart. Tumia `TRUST_PROXY=1` tu kama kuna proxy moja inayoandika upya X-Forwarded-For. Tumia instance moja na disk ya kudumu. Hifadhi nakala salama za SQLite na files pamoja. Simamisha mchakato wakati wa kunakili folda nzima au tumia SQLite online backup. Linda nakala kwa kuwa zina taarifa za wateja.

## Majaribio

```sh
npm test
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
```

Kwa Chromium ya mfumo unaweza kuweka `CHROME` kuwa njia ya executable. Majaribio hutumia hifadhidata za muda, malipo ya mfano na miito ya API iliyoigizwa. Thibitisha webhook, viwango vya bei, Sender ID, barua pepe na upokeaji wa SMS kwa akaunti yako kabla ya kuanza kuuza.
