/** Release notes shown in the "Release Notes" tab. Newest first; bundled so it works offline. */
export type ReleaseNote = {
  version: string;
  date: string;
  tr: string[];
  en: string[];
};

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: '0.12.0',
    date: '2026-12-28',
    tr: [
      'Tırmanırken patiler artık tam pencerenin kenarına basıyor; önceden pencerenin içine giriyordu.',
      'Kuş, tavuk, ördek, baykuş, penguen, ahtapot ve kaplumbağa için yeni tırmanma çizimleri.',
      'Gerçek hava durumu: şehrini seç, yağmur ve kar masaüstüne gelsin, hayvanlar sıcağa, soğuğa ve fırtınaya tepki versin.',
      'Odak ve mola süresini, gece saatlerini ve klavye kısayollarını kendin seçebilirsin.',
      'Tekrarlayan hatırlatıcılar: her gün, hafta içi ya da her hafta.',
      'Aynı anda 12 hayvan (önceden 6) ve ilk açılışta kısa bir tanıtım turu.',
      'Hesabını ve çevrimiçi verilerini uygulamadan silebilirsin; galeride arama ve şikayet var.',
    ],
    en: [
      'Climbing paws now land exactly on the window edge; before, they went inside the window.',
      'New climbing drawings for the bird, chicken, duck, owl, penguin, octopus and turtle.',
      'Real weather: pick your city and its rain and snow reach your desktop, and animals react to heat, cold and storms.',
      'Choose your own focus and break times, night hours and keyboard shortcuts.',
      'Repeating reminders: every day, on weekdays or every week.',
      'Up to 12 animals at once (was 6) and a short tour on the first start.',
      'Delete your account and online data from the app; the gallery has search and reporting.',
    ],
  },
  {
    version: '0.11.17',
    date: '2026-12-28',
    tr: [
      'Yeni bilgisayarda giriş yapınca buluttaki eski yedeğin artık kendiliğinden ezilmiyor.',
      'Takvim bağlantın ve doğum günün artık bulut yedeğine girmiyor; eski yedektekiler ilk yeni yedekle silinir.',
      'Ayar dosyası bozulursa son sağlam kopya kullanılıyor: hayvanların ve puanların kaybolmaz.',
      'Pencere sürüklerken hayvanlar yine her karede takip ediyor (30 kare sınırı onları yavaşlatıyordu).',
      'Hayvan ekranı çökerse kendiliğinden geri geliyor.',
      'Oyun, film ya da sunum tam ekran olunca hayvanlar gizleniyor (Ayarlar > Sağlık ve odak).',
      'Boştayken daha az iş: kapalı özellikler artık arka planda çalışmıyor, ekran kilitliyken her şey duruyor.',
      'Güncelleme yalnızca doğrulanabilirse kuruluyor; tanı raporunda bellek kullanımı da var.',
    ],
    en: [
      'Signing in on a new PC no longer overwrites your older cloud backup by itself.',
      'Your calendar link and birthday are no longer part of the cloud backup; the next backup removes them from the old one.',
      'If the settings file gets damaged, the last good copy is used: your animals and points are safe.',
      'Animals follow dragged windows on every frame again (the 30 fps limit slowed them down).',
      'If the animal overlay crashes, it comes back by itself.',
      'Animals hide while a game, film or presentation is full screen (Settings > Health and focus).',
      'Less work when idle: features you switched off no longer run, and everything stops while the screen is locked.',
      'Updates are installed only when they can be verified; the diagnostic report now lists memory use.',
    ],
  },
  {
    version: '0.11.16',
    date: '2026-12-25',
    tr: [
      'Ayarların en altına "DeskPaws\'ı tamamen kapat" düğmesi eklendi (arka plandakiyle birlikte kapatır).',
    ],
    en: [
      'A "Quit DeskPaws completely" button at the bottom of Settings (also stops the background part).',
    ],
  },
  {
    version: '0.11.15',
    date: '2026-12-25',
    tr: [
      'Çok daha az bellek: kontrol paneli kapatılınca tamamen boşaltılıyor, açılınca yeniden kuruluyor.',
      'Hayvan çizimi 30 kareye (hepsi uyurken 10 kareye) indi; bu CPU ve GPU kullanımını da azaltıyor.',
      'Her işlem için bellek üst sınırı konuldu.',
    ],
    en: [
      'Much less memory: the control panel is fully released when closed and rebuilt when opened.',
      'Animal drawing runs at 30 fps (10 fps while everyone sleeps), which also lowers CPU and GPU use.',
      'A memory ceiling for every renderer process.',
    ],
  },
  {
    version: '0.11.14',
    date: '2026-12-25',
    tr: [
      'Tırmanma baştan çizildi: dört ayaklılar dik duruyor, ön patiler duvarda sırayla yukarı uzanıyor, arka patiler basıyor, kuyruk aşağı sarkıyor.',
      'Kuş, tavuk, ördek, penguen, kaplumbağa ve ahtapot artık yan yatmıyor; duvara dik şekilde tutunuyor.',
    ],
    en: [
      'Climbing redrawn from scratch: four-legged animals stay upright, front paws reach up the wall in turns, hind paws push, the tail hangs down.',
      'Birds, chickens, ducks, penguins, turtles and octopuses no longer lie sideways; they cling to the wall upright.',
    ],
  },
  {
    version: '0.11.13',
    date: '2026-12-16',
    tr: [
      'Tırmanma animasyonu düzeltildi: vücut duvardan uzak duruyor, sadece patiler (ön ve arka) duvara değiyor.',
    ],
    en: [
      'Climbing animation fixed: the body stays away from the wall and only the paws (front and hind) touch it.',
    ],
  },
  {
    version: '0.11.12',
    date: '2026-12-16',
    tr: [
      'Yeni tırmanış animasyonu: patiler sırayla yukarı uzanıyor, arka bacaklar duvara basıyor, kafa duvara dönük.',
      'Odak modunda hayvanlar sakin kalıyor, mola başlayınca hep birlikte zıplayıp kutluyor.',
      'Günlük sekmesinde "Tanı raporu kopyala" düğmesi: sorun yaşarsan tek tıkla panoya kopyalayıp gönderebilirsin (takvim bağlantın ve doğum günün rapora girmez).',
    ],
    en: [
      'New climbing animation: paws reach up in turns, hind legs push against the wall, the head faces the wall.',
      'In focus mode the animals stay calm and all hop and cheer when a break starts.',
      'A "Copy diagnostic report" button in the Logs tab: one click copies a report to send when something goes wrong (your calendar link and birthday are never included).',
    ],
  },
  {
    version: '0.11.11',
    date: '2026-12-15',
    tr: [
      'Pencere konumları artık çok daha sık yenileniyor: pencereyi sürüklerken üstündeki hayvan neredeyse gecikmesiz geliyor.',
    ],
    en: [
      'Window positions are now refreshed far more often: animals on a dragged window follow with almost no delay.',
    ],
  },
  {
    version: '0.11.10',
    date: '2026-12-15',
    tr: [
      'Hayvanlar artık ekranın sol ve sağ kenarından tırmanıp bir süre asılı kalıyor, sonra bırakıp düşüyor (tam ekran programlarda da çalışır).',
    ],
    en: [
      'Animals now climb the left and right screen edges, hang there for a while and let go (works with full-screen apps too).',
    ],
  },
  {
    version: '0.11.9',
    date: '2026-12-14',
    tr: [
      'Tırmanma animasyonu düzeltildi: kedi, köpek gibi hayvanlar artık yan yatmıyor, duvara dik tırmanıyor.',
    ],
    en: [
      'Fixed the climbing animation: cats, dogs and others no longer lie sideways, they climb upright.',
    ],
  },
  {
    version: '0.11.8',
    date: '2026-12-14',
    tr: ['Tırmanma denemeleri günlükte (Günlük sekmesi, hata ayıklama) nedenleriyle görünüyor.'],
    en: ['Climb attempts now show up in the log (debug) with the reason when none is possible.'],
  },
  {
    version: '0.11.7',
    date: '2026-12-14',
    tr: ['Doğum günü seçerken yıl artık kaydediliyor (eskiden hep 2000 görünüyordu).'],
    en: ['The birthday year is now kept when you pick it (it always showed 2000 before).'],
  },
  {
    version: '0.11.6',
    date: '2026-12-14',
    tr: ['Hayvanlar artık DeskPaws kontrol penceresinin üstüne de çıkıp durabiliyor.'],
    en: ['Animals can now also climb onto and stand on the DeskPaws control window.'],
  },
  {
    version: '0.11.5',
    date: '2026-12-14',
    tr: ['Pencerenin üstündeki hayvanlar, pencere hareket edince çok daha hızlı takip ediyor.'],
    en: ['Animals on top of a window now follow it much faster when it moves.'],
  },
  {
    version: '0.11.4',
    date: '2026-12-13',
    tr: [
      'Aksesuarlar artık kafanın ortasına düzgün oturuyor, çizimler büyüdü. Atkı ve papyon boyna taşındı.',
      'Ses efektleri: hayvanlar sevilince, zıplayınca, yemek yiyince ve hatırlatıcıda küçük sesler çıkarıyor. Ayarlardan açılır (varsayılan kapalı).',
    ],
    en: [
      'Accessories now sit properly on the middle of the head and are bigger. Scarf and bow tie moved to the neck.',
      'Sound effects: small sounds when petted, jumping, eating and for reminders. Turn them on in Settings (off by default).',
    ],
  },
  {
    version: '0.11.3',
    date: '2026-12-13',
    tr: [
      'Hayvanlar artık pencerelerin kenarını kendileri bulup tırmanıyor.',
      'Arada tıklanamaz hale gelme sorunu düzeltildi: takılı kalan sürükleme kendini bırakıyor.',
    ],
    en: [
      'Animals now walk over to window sides and climb them on their own.',
      'Fixed animals sometimes becoming unclickable: a stuck drag now lets go by itself.',
    ],
  },
  {
    version: '0.11.2',
    date: '2026-12-08',
    tr: ['Hayvanların bazen tutulup sürüklenememesi düzeltildi.'],
    en: ['Fixed animals sometimes not being grabbable or draggable.'],
  },
  {
    version: '0.11.1',
    date: '2026-12-03',
    tr: ['Bir pencereyi sürüklerken üstündeki hayvan artık pencereyle birlikte anında gidiyor.'],
    en: ['Animals standing on a window now ride along instantly while you drag it.'],
  },
  {
    version: '0.11.0',
    date: '2026-12-03',
    tr: [
      'Yeni türler: at, unicorn, kirpi, ahtapot ve karınca ailesi.',
      'Takvim: Google ya da Outlook takviminin iCal bağlantısını ekle, toplantıdan önce hayvanlar zil çalıp haber versin.',
      'Online galeride beğeni ve "Popüler / En yeni" sıralaması.',
      'Yeni diller: Almanca ve İspanyolca.',
    ],
    en: [
      'New species: horse, unicorn, hedgehog, octopus and an ant family.',
      'Calendar: add your Google or Outlook iCal link and the animals ring a bell before meetings.',
      'Likes and "Popular / Newest" sorting in the online gallery.',
      'New languages: German and Spanish.',
    ],
  },
  {
    version: '0.10.0',
    date: '2026-12-03',
    tr: [
      'Yeni türler: ayı, rakun, tavuk, ördek, baykuş ve kurbağa.',
      'Günlük görevler: her gün 3 görev, hepsi bitince +50 bonus. Günlük hediye seriyle büyür.',
      'Başarımlar 65 oldu; mağazaya parti şapkası, kep, kulaklık, papyon, atkı, hale, cadı ve korsan şapkası geldi.',
      'Hayvan profili: karakteri, en sevdiği yemek, birlikte geçen günler; paylaşılabilir kart resmi.',
      'Bir dosyayı hayvanın üstüne sürükleyince "yer" (dosyaya hiç dokunulmaz).',
      'Pil azalınca hayvanlar yorulur, şarja takınca sevinir.',
      'Hesap: e-posta ve şifreyle giriş yap, verilerin buluta yedeklensin; başka bilgisayarda geri yükle.',
      'Hayvan Paketleri sekmesinde Online galeri: paketleri indir ya da kendi paketini paylaş.',
    ],
    en: [
      'New species: bear, raccoon, chicken, duck, owl and frog.',
      'Daily quests: 3 a day, +50 bonus when all are done. The daily gift grows with your streak.',
      '65 achievements; new store items: party hat, cap, headphones, bow tie, scarf, halo, witch and pirate hats.',
      'Animal profile: personality, favourite food, days together; a shareable card image.',
      'Drag a file onto an animal and it "eats" it (the file is never touched).',
      'Animals get tired on low battery and cheer when you plug in.',
      'Account: sign in with email and password to back up to the cloud and restore on another PC.',
      'Online gallery in Animal Packs: download packs or share your own.',
    ],
  },
  {
    version: '0.9.0',
    date: '2026-12-03',
    tr: [
      'Kedi, köpek ve tilki imleci kovalar; fare ve tavşan kaçar.',
      'İfadeler: şaşırınca ünlem, sersemleyince soru işareti, çok tıklanınca kızgınlık, sevilince ışıltı.',
      'Numaralar: ejderha alev püskürtür, penguen karnının üstünde kayar, hayalet kaybolup başka yerde belirir.',
      'Hayvanlar pencere kenarına tırmanır, pencerenin arkasından kafasını uzatıp bakar.',
      'Çöp kutusuna dosya atınca biri karıştırmaya gider; saat başı herkes selam verir.',
      'Uzun süre aralıksız çalışınca mola hatırlatması; yazarken hayvanlar klavyeye bakar.',
      'Özel günler: yılbaşı, bayramlar, 23 Nisan, 29 Ekim, Cadılar Bayramı ve doğum günün.',
      'Akşamları yıldızlar, yaz gecelerinde ateş böcekleri, yağmurdan sonra gökkuşağı.',
      'Yeni Notlar sekmesi: hatırlatıcılar ve bir hayvanın tuttuğu yapılacaklar tabelası.',
      'Birden fazla monitörde hayvanlar ekranlar arasında yürüyerek geçer.',
    ],
    en: [
      'Cats, dogs and foxes chase the pointer; mice and rabbits run away.',
      'Emotes: surprise, confusion after a fall, grumpy when clicked a lot, sparkles when petted.',
      'Tricks: dragons breathe fire, penguins belly-slide, ghosts vanish and reappear.',
      'Animals climb window sides and peek out from behind windows.',
      'Someone rummages when files go to the recycle bin; everyone says hello on the hour.',
      'Break reminder after long uninterrupted work; animals watch you type.',
      'Special days: New Year, feasts, 23 April, 29 October, Halloween and your birthday.',
      'Stars in the evening, fireflies on summer nights, a rainbow after the rain.',
      'New Notes tab: reminders and a to-do sign held by an animal.',
      'With several monitors, animals walk from one screen to the next.',
    ],
  },
  {
    version: '0.8.0',
    date: '2026-12-03',
    tr: [
      'Yeni hayvanlar: penguen, kertenkele ve ejderha.',
      'Müzik çalınca hayvanlar dans eder, nota saçar.',
      'Windows bildirimi gelince köşeye en yakın hayvan dönüp bakar (içerik asla okunmaz).',
      'Hayvan Paketleri sekmesi: tek dosyalık paket ekle, dışa aktar, kaldır.',
      'Hayvanlara isim ver; tepsi menüsünden hızlıca hayvan ekle.',
    ],
    en: [
      'New animals: penguin, lizard and dragon.',
      'Animals dance and toss notes while music plays.',
      'When a Windows notification pops up, the nearest animal turns to look (content is never read).',
      'Animal Packs tab: import, export and remove single-file packs.',
      'Name your animals; add one quickly from the tray menu.',
    ],
  },
  {
    version: '0.7.1',
    date: '2026-12-03',
    tr: ['Ayarlar sekmesi düzeltildi: tam genişlik ve temaya uyan kaydırma çubuğu.'],
    en: ['Settings tab fixed: full width and a scrollbar that matches the theme.'],
  },
  {
    version: '0.7.0',
    date: '2026-12-03',
    tr: [
      'Puanlar: besleyerek, oynayarak, severek ve odak turlarıyla puan kazan.',
      'Mağaza: puanlarla şapka, gözlük, taç gibi aksesuarlar al.',
      '13 başarım ve İstatistikler sekmesi.',
      'Fotoğraf modu (Ctrl+Alt+S) ve Galeri: yalnızca hayvanlar çekilir, masaüstün asla.',
    ],
    en: [
      'Points: earn them by feeding, playing, petting and focus rounds.',
      'Store: buy accessories like hats, glasses and crowns with points.',
      '13 achievements and a Statistics tab.',
      'Photo mode (Ctrl+Alt+S) and Gallery: only your animals are captured, never your desktop.',
    ],
  },
  {
    version: '0.6.0',
    date: '2026-12-03',
    tr: [
      'Yeni hayvanlar: tavşan, tilki, panda, hayalet ve kaplumbağa.',
      'Tilki tavşanı, kedi kuşu kovalar.',
      'Hava efektleri: mevsime göre kar, çiçek yaprakları ya da sonbahar yaprakları; istersen yağmur.',
      'Mevsimlik: Noel şapkası aksesuarı ve balkabağı hayalet.',
    ],
    en: [
      'New animals: rabbit, fox, panda, ghost and turtle.',
      'Foxes chase rabbits, cats chase birds.',
      'Weather: snow, petals or autumn leaves by season; rain if you like.',
      'Seasonal: Santa hat accessory and a pumpkin ghost.',
    ],
  },
  {
    version: '0.5.0',
    date: '2026-12-03',
    tr: [
      'Odak modu (Pomodoro): 25 dakika çalışma, 5 dakika mola. Odakta hayvanlar uyur, molada coşar. Ctrl+Alt+O.',
      'Su hatırlatıcı: belirlediğin aralıkla hayvanlar su balonu gösterir.',
      'Gece modu: 23:00–07:00 arası hayvanlar uykulu.',
      'Bilgisayar çok meşgulken (oyun, derleme) hayvanlar sessizce uyur.',
      'Pilde tasarruf: pille çalışırken daha az kare çizilir.',
    ],
    en: [
      'Focus mode (Pomodoro): 25 minutes of work, 5 minutes break. Animals sleep while you focus. Ctrl+Alt+O.',
      'Water reminder: animals show a water bubble at the interval you choose.',
      'Night mode: animals are sleepy from 23:00 to 07:00.',
      'While the computer is very busy (games, builds) animals nap quietly.',
      'Battery saver: fewer frames are drawn on battery.',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-12-03',
    tr: [
      'Bakım: her hayvanın tokluk, mutluluk ve enerji göstergesi var; zamanla azalır.',
      'Panelde Besle ve Oyna düğmeleri; hayvana tıklayıp sevmek de mutlu eder.',
      'Konuşma balonları: acıkınca, yorulunca ya da üzülünce söyler.',
      'Aksesuarlar (fiyonk, şapka, taç, çiçek, gözlük) ve renk seçimi.',
      'Yeni ayarlar: tema (sistemle aynı dahil), Windows ile başlatma, hareketlilik, balonlar, tırmanma, rahat mod; hepsi kaydedilir.',
      'Kısayollar: Ctrl+Alt+P duraklat, Ctrl+Alt+D panel, Ctrl+Alt+F hepsini besle.',
    ],
    en: [
      'Care: every animal has fullness, happiness and energy that drop over time.',
      'Feed and Play buttons in the panel; clicking an animal pets it.',
      'Speech bubbles: animals tell you when they are hungry, tired or sad.',
      'Accessories (bow, hat, crown, flower, glasses) and custom colours.',
      'New settings: theme (incl. system), start with Windows, activity, bubbles, climbing, relaxed mode; all saved.',
      'Shortcuts: Ctrl+Alt+P pause, Ctrl+Alt+D panel, Ctrl+Alt+F feed everyone.',
    ],
  },
  {
    version: '0.3.1',
    date: '2026-12-03',
    tr: [
      'Yeni hayvanlar: kuş (muhabbet kuşu, serçe, kızılgerdan, kanarya) ve yılan.',
      'Sürüm notları sekmesi eklendi; Ayarlar sekmesi en sağa taşındı.',
    ],
    en: [
      'New animals: bird (budgie, sparrow, robin, canary) and snake.',
      'Added a Release Notes tab; Settings moved to the far right.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-12-02',
    tr: [
      'Köpek ve fare geldi, aynı anda 6 hayvana kadar sahiplenebilirsin.',
      'Hayvanlar birbiriyle oynuyor: kedi fareye atlar, köpek kediyi kovalar.',
      'Hayvanlar pencerelerin üstünde ve masaüstü ikonlarında yürüyebiliyor.',
    ],
    en: [
      'Dogs and mice arrived; adopt up to 6 animals at once.',
      'Animals play together: cats pounce at mice, dogs chase cats.',
      'Animals can walk on window edges and desktop icons.',
    ],
  },
  {
    version: '0.2.2',
    date: '2026-12-02',
    tr: ['Kurulum ve güncellemeler çok daha hızlı: güncellemede sadece değişen kısım iniyor.'],
    en: ['Much faster install and updates: only the changed part is downloaded.'],
  },
  {
    version: '0.2.1',
    date: '2026-12-02',
    tr: ['Otomatik güncelleme ve Ayarlar’da “Şimdi denetle” düğmesi.'],
    en: ['Automatic updates and a “Check now” button in Settings.'],
  },
  {
    version: '0.2.0',
    date: '2026-12-02',
    tr: ['Gerçek kedi animasyonları, renk çeşitleri ve klasik/minyon boy seçeneği.'],
    en: ['Real cat animations, colour variants and classic/mini sizes.'],
  },
  {
    version: '0.1.1',
    date: '2026-12-01',
    tr: ['Yeni kurulum sihirbazı.'],
    en: ['New setup wizard.'],
  },
  {
    version: '0.1.0',
    date: '2026-12-01',
    tr: ['İlk sürüm: fizik, dünya ve kontrol penceresi.'],
    en: ['First release: physics, world and control window.'],
  },
];
