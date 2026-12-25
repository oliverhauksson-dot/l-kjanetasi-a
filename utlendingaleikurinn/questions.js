/* The questions of Útlendingaleikurinn (jurtu.com's quiz with friends, see game.js). Loaded when the game opens.

   Every question is open: "Name a ...". Each answer we accept is on the question's list, in one of 4 tiers:
     1: the answers almost everyone thinks of          10 points
     2: good answers                                    25 points
     3: rare answers                                    50 points
     4: the rarest ones that almost nobody thinks of   100 points
   One line per tier, answers split by ";". Other spellings of the same answer go after "=" (Iceland's letters,
   accents, capitals, spaces and dashes don't matter, and small typos are forgiven).
   "no:" lines are answers we DON'T accept, with a short note shown to the player ("Pterodactyl>Not a dinosaur!").
   "strip:" removes a word from the start or end of what is typed, like "sea" in "Red Sea".
   To add a question: copy one, give it a new id (letters, digits and "-", at most 24) and a topic from TOPICS.
   Players don't choose a topic: a game is a random draw from all the questions. The topic only shows as a small label.
   There are two kinds of question, and the games are mostly the first kind (6 of every 7 questions):
   - Everyday questions that anyone can answer: wide ones like "Name a dog breed" or "Name a country in Africa", with
     long answer lists. Every right answer scores, and a long tail of rare ones is worth 100, so a rare answer is the
     bonus. Their ids start with "e-" (they are at the end of this file), and the hand-written questions below that
     anyone can answer too are listed in EASY at the very end.
   - Questions for fans, one in each game: kinda hard but NICHE, a short list a real fan could know all of (the seven
     dwarfs, Santa's reindeer), not a huge one. Few tier 1 answers, and a long tail of rare ones.
   EASY_SHARE in game.js sets how many are everyday ones. The Daily Dive takes the same share every day. Adding or
   removing a question changes which ones the Daily Dive picks from then on, so best not in the middle of a day.
   The 10,000+ questions in bank/ (see bank/README.md) are very niche, so a game of 5, 7 or 10 questions has none of
   them unless EASY_SHARE is lowered. */
(() => {
  const TOPICS = [
    { id: 'geo', name: 'Geography', ico: '🌍' },
    { id: 'animals', name: 'Animals', ico: '🦊' },
    { id: 'nature', name: 'Nature', ico: '🌿' },
    { id: 'sport', name: 'Sport', ico: '⚽' },
    { id: 'food', name: 'Food', ico: '🍕' },
    { id: 'screen', name: 'Movies & TV', ico: '🎬' },
    { id: 'games', name: 'Games', ico: '🎮' },
    { id: 'music', name: 'Music', ico: '🎸' },
    { id: 'books', name: 'Books', ico: '📚' },
    { id: 'history', name: 'History & myths', ico: '🏛️' },
    { id: 'science', name: 'Science', ico: '🔬' },
    { id: 'art', name: 'Art', ico: '🎨' },
    { id: 'brands', name: 'Brands', ico: '🏷️' },
    { id: 'mix', name: 'A bit of everything', ico: '🎲' },
    { id: 'iceland', name: 'Iceland', ico: '🌋' },
  ];
  const QS = [];
  const Q = (id, topic, q, text) => QS.push({ id, topic, q, text });

  /* ---------------- Geography ---------------- */
  Q('geo-ia', 'geo', 'Name a country whose name ends in -IA', `
1: Russia; India; Australia; Austria; Colombia
2: Croatia; Bulgaria; Romania; Serbia; Slovakia; Slovenia; Nigeria; Indonesia; Malaysia; Georgia; Saudi Arabia; Syria; Estonia; Latvia; Lithuania; Albania; Bolivia; Ethiopia; Tunisia; Algeria; Mongolia
3: Cambodia; Czechia; Armenia; Namibia; Zambia; Tanzania; Somalia; Liberia; Gambia=The Gambia; North Macedonia=Macedonia; Bosnia=Bosnia and Herzegovina
4: Mauritania; Micronesia; Saint Lucia=St Lucia
no: Kenya=Libya>Close, but that ends in -YA!`);
  Q('geo-landlocked', 'geo', 'Name a country with no coastline (landlocked)', `
1: Switzerland; Austria; Hungary; Czechia=Czech Republic; Mongolia
2: Nepal; Bolivia; Paraguay; Luxembourg; Afghanistan; Kazakhstan; Belarus; Slovakia; Serbia; Liechtenstein; Vatican City=Vatican; San Marino; Andorra; Ethiopia; Uganda; Zimbabwe; Zambia; Chad; Mali; Niger
3: Bhutan; Laos; Uzbekistan; Kyrgyzstan; Tajikistan; Turkmenistan; Moldova; North Macedonia=Macedonia; Kosovo; Armenia; Azerbaijan; Rwanda; Burundi; Malawi; Botswana; South Sudan
4: Lesotho; Eswatini=Swaziland; Burkina Faso; Central African Republic=CAR
no: Australia>Not even close, Australia has coast all the way around!;Gambia=The Gambia>Tiny, but it has a coast!`);
  Q('geo-africa', 'geo', 'Name a country in Africa', `
1: Egypt; South Africa; Nigeria; Kenya; Morocco
2: Ghana; Ethiopia; Algeria; Tunisia; Libya; Sudan; Somalia; Tanzania; Uganda; Zimbabwe; Madagascar; Senegal; Cameroon; Congo=Republic of the Congo=Republic of Congo=Congo-Brazzaville; DR Congo=Democratic Republic of the Congo=DRC=Congo-Kinshasa=Democratic Republic of Congo; Angola; Ivory Coast=Côte d'Ivoire; Mali; Namibia; Rwanda; Zambia; Mozambique; Botswana
3: Niger; Chad; Liberia; Sierra Leone; Gambia=The Gambia; Guinea; Burkina Faso; Benin; Togo; Gabon; Eritrea; Djibouti; Malawi; Lesotho; Eswatini=Swaziland; Mauritius; Mauritania; South Sudan; Burundi; Cape Verde=Cabo Verde; Seychelles; Central African Republic=CAR
4: Equatorial Guinea; Guinea-Bissau; Comoros; São Tomé and Príncipe=Sao Tome`);
  Q('geo-eu-capital', 'geo', 'Name a capital city in Europe', `
1: London; Paris; Berlin; Rome; Madrid; Reykjavík; Oslo; Copenhagen; Stockholm
2: Helsinki; Dublin; Lisbon; Amsterdam; Brussels; Vienna; Athens; Warsaw; Prague; Budapest; Bern; Moscow=Moskva; Kyiv=Kiev; Tallinn; Riga; Vilnius; Bucharest
3: Sofia; Belgrade; Zagreb; Ljubljana; Bratislava; Luxembourg; Monaco; Valletta; Minsk; Tirana; Sarajevo; Skopje; Podgorica; Chișinău; Nicosia; Edinburgh; Cardiff; Belfast
4: Andorra la Vella; San Marino; Vatican City=Vatican; Vaduz; Pristina; Tórshavn
no: Geneva=Zurich>Not the capital! It is Bern.;Barcelona>Not the capital! It is Madrid.;Milan=Venice>Not the capital! It is Rome.;Istanbul>Not the capital, and Turkey's capital Ankara is in Asia!`);
  Q('geo-us-state', 'geo', 'Name a US state', `
1: California=Cali; Texas; Florida; New York; Hawaii; Alaska
2: Washington; Nevada; Arizona; Colorado; Utah; Oregon; Ohio; Michigan; Illinois; Georgia; Virginia; New Jersey; Massachusetts; Pennsylvania; Tennessee; Louisiana; Kentucky; Kansas; Montana; Oklahoma; Indiana; North Carolina; South Carolina; Alabama; Mississippi; Missouri; Minnesota; Wisconsin; Iowa; Idaho
3: New Mexico; Nebraska; Arkansas; Maryland; Connecticut; Maine; South Dakota; West Virginia
4: Delaware; Rhode Island; New Hampshire; North Dakota; Wyoming; Vermont
strip: state$`);
  Q('geo-island', 'geo', 'Name a country made of one or more islands', `
1: Iceland; Japan; Madagascar; Cuba; Jamaica; Ireland; New Zealand; United Kingdom=UK=Great Britain=Britain
2: Philippines; Indonesia; Sri Lanka; Malta; Cyprus; Singapore; Taiwan; Fiji; Maldives; Bahamas; Haiti; Dominican Republic; Australia; Barbados; Trinidad and Tobago=Trinidad; Mauritius; Seychelles
3: Bahrain; Papua New Guinea; Samoa; Tonga; Vanuatu; Solomon Islands; Cape Verde=Cabo Verde; Comoros; Saint Lucia=St Lucia; Grenada; Dominica; Antigua and Barbuda=Antigua; East Timor=Timor-Leste; Brunei
4: Tuvalu; Kiribati; Nauru; Palau; Marshall Islands; Micronesia; Saint Kitts and Nevis=St Kitts and Nevis=St Kitts; Saint Vincent and the Grenadines=St Vincent; São Tomé and Príncipe=Sao Tome
no: Greenland>Greenland is part of Denmark, not its own country (yet)!;Hawaii>Hawaii is a US state!;Faroe Islands=Faroes>The Faroes belong to Denmark!`);
  Q('geo-south-america', 'geo', 'Name a country in South America', `
1: Brazil; Argentina
2: Chile; Peru; Colombia; Uruguay
3: Venezuela; Ecuador; Bolivia; Paraguay
4: Guyana; Suriname
no: Mexico>Mexico is in North America!;French Guiana>French Guiana is part of France!;Panama=Costa Rica>That is Central America!`);
  Q('geo-euro', 'geo', 'Name a country that uses the euro', `
1: Germany; France; Spain; Italy
2: Netherlands=Holland; Belgium; Portugal; Austria; Ireland; Greece; Finland
3: Luxembourg; Estonia; Latvia; Lithuania; Slovakia; Slovenia; Croatia; Malta; Cyprus; Bulgaria
4: Monaco; San Marino; Vatican City=Vatican; Andorra; Montenegro; Kosovo
no: Denmark=Sweden=Poland=Hungary=Czechia=Czech Republic=Romania>In the EU, but they still have their own money!;Iceland=Norway=Switzerland=United Kingdom=UK>Not the euro, they have their own money!;Australia>Wrong side of the world! They pay with Australian dollars.`);
  Q('geo-asia-capital', 'geo', 'Name a capital city in Asia', `
1: Tokyo; Beijing; Seoul; Bangkok; New Delhi=Delhi
2: Manila; Jakarta; Hanoi; Kuala Lumpur; Singapore; Taipei; Kabul; Tehran; Baghdad; Riyadh; Islamabad; Dhaka; Kathmandu; Doha; Abu Dhabi; Beirut; Damascus; Ankara
3: Phnom Penh; Vientiane; Ulaanbaatar=Ulan Bator; Pyongyang; Colombo; Male; Muscat; Kuwait City; Manama; Amman; Sanaa; Astana; Tashkent; Bishkek; Baku; Tbilisi; Yerevan
4: Naypyidaw; Dili; Bandar Seri Begawan; Thimphu; Ashgabat; Dushanbe; Sri Jayawardenepura Kotte
no: Hong Kong>Hong Kong is a city in China, not a capital!;Mumbai>Not the capital! It is New Delhi.;Shanghai>Not the capital! It is Beijing.;Dubai>Not the capital! It is Abu Dhabi.;Istanbul>Not the capital! It is Ankara.`);
  Q('geo-germany', 'geo', 'Name a country that borders Germany', `
1: France; Austria; Poland
2: Switzerland; Netherlands=Holland; Denmark; Belgium
3: Czechia=Czech Republic; Luxembourg
no: Italy>Close, but the Alps are in the way. Switzerland and Austria are between them!;Hungary>Austria is in between!;Australia>That one is on the other side of the world!`);
  Q('geo-m', 'geo', 'Name a country that starts with M', `
1: Mexico; Morocco; Malta
2: Madagascar; Malaysia; Maldives; Mali; Monaco; Mongolia; Montenegro; Mozambique
3: Malawi; Mauritius; Moldova; Myanmar=Burma; Mauritania
4: Marshall Islands; Micronesia
no: Macedonia>It is called North Macedonia now!`);
  Q('geo-b', 'geo', 'Name a country that starts with B', `
1: Brazil; Belgium
2: Bulgaria; Bolivia; Belarus; Bangladesh; Bahamas; Bosnia and Herzegovina=Bosnia
3: Bahrain; Barbados; Belize; Botswana; Bhutan; Brunei
4: Benin; Burkina Faso; Burundi
no: Britain>Its real name is the United Kingdom!;Burma>It is called Myanmar now!`);
  Q('geo-sea', 'geo', 'Name a sea', `
1: Mediterranean; North Sea=North; Baltic; Caribbean; Red Sea=Red; Black Sea=Black; Dead Sea=Dead
2: Caspian; Arabian; Adriatic; Aegean; Norwegian; South China; Bering; Irish; Greenland; Sea of Japan=Japan
3: Ionian; Tyrrhenian; Barents; Yellow; East China; Coral; Tasman; Labrador; Celtic; Sargasso; Aral; Okhotsk; Marmara; Azov; Andaman; White; Philippine; Java; Irminger
4: Ligurian; Kara; Laptev; Arafura; Timor; Banda; Celebes; Sulu; Weddell; Ross; Beaufort; Chukchi; East Siberian; Balearic; Alboran; Bismarck; Solomon; Wadden
no: Atlantic=Pacific=Indian=Arctic=Southern>That is an ocean, not a sea!
strip: ^seaof;^the;sea$`);

  /* ---------------- Animals ---------------- */
  Q('an-flightless', 'animals', 'Name a bird that can\'t fly', `
1: Penguin; Ostrich; Emu; Kiwi
2: Cassowary; Rhea; Dodo; Kakapo; Emperor penguin; King penguin
3: Takahe; Weka; Great auk=Geirfugl; Moa; Elephant bird; Steamer duck; Flightless cormorant; Gentoo penguin; Adelie penguin; Chinstrap penguin; Macaroni penguin; Rockhopper penguin; Little penguin=Fairy penguin; African penguin; Galapagos penguin; Humboldt penguin
4: Inaccessible Island rail; Kagu
no: Chicken=Hen=Turkey=Peacock>It can flap up a little bit, so it CAN fly!`);
  Q('an-cat', 'animals', 'Name a member of the cat family (wild or pet)', `
1: Lion; Tiger; Cheetah; Leopard
2: Jaguar; Lynx; Puma=Cougar=Mountain lion; Snow leopard; Black panther=Panther; House cat=Cat=Domestic cat; Bobcat; Persian; Siamese; Maine Coon; Sphynx
3: Ocelot; Serval; Caracal; Clouded leopard; Wildcat; Sand cat; Pallas's cat=Manul; Bengal; Ragdoll; British Shorthair; Norwegian Forest cat; Scottish Fold; Russian Blue; Abyssinian; Liger
4: Margay; Fishing cat; Jaguarundi; Black-footed cat; Rusty-spotted cat; Marbled cat; Kodkod; Oncilla; Andean cat; Flat-headed cat; African golden cat; Leopard cat; Jungle cat; Geoffroy's cat; Bay cat; Sabre-toothed cat=Sabretooth=Saber-toothed tiger=Smilodon; Tigon
no: Hyena>It looks a bit like one, but it is not in the cat family!;Catfish>Ha! That is a fish.`);

  /* ---------------- Sport ---------------- */
  Q('sp-summer', 'sport', 'Name a sport at the Summer Olympics', `
1: Athletics=Track and field=Running; Swimming; Football=Soccer; Basketball; Gymnastics; Tennis
2: Handball; Volleyball; Cycling; Boxing; Judo; Taekwondo; Wrestling; Rowing; Sailing; Diving; Fencing; Archery; Shooting; Golf; Weightlifting; Table tennis=Ping pong; Badminton; Hockey=Field hockey; Water polo; Beach volleyball; Triathlon; Skateboarding; Surfing; Equestrian=Horse riding; Rugby=Rugby sevens; Canoeing=Canoe=Kayak=Kayaking
3: Sport climbing=Climbing; Breaking=Breakdance=Breakdancing; Modern pentathlon=Pentathlon; Trampoline; Artistic swimming=Synchronised swimming; BMX; Mountain biking; Karate; Baseball; Softball; Marathon; Decathlon; Heptathlon; Javelin; Discus; Shot put; High jump; Long jump; Pole vault; Hurdles
4: Rhythmic gymnastics; Dressage; Show jumping; Eventing; Keirin; Race walking; Steeplechase; Hammer throw; Triple jump; Cricket; Flag football; Lacrosse; Squash; Tug of war
no: Ice hockey=Skiing=Curling=Snowboarding=Figure skating=Bobsleigh>That is a Winter Olympics sport!;Darts=Chess=Bowling=Esports>Not in the Olympics (yet)!`);
  Q('sp-winter', 'sport', 'Name a sport at the Winter Olympics', `
1: Skiing=Alpine skiing=Downhill; Ice hockey=Hockey; Figure skating=Skating=Ice skating; Snowboarding=Snowboard
2: Ski jumping; Bobsleigh=Bobsled; Curling; Speed skating; Biathlon; Cross-country skiing; Luge; Skeleton
3: Freestyle skiing; Nordic combined; Short track; Slalom; Super-G; Halfpipe; Moguls; Big air; Slopestyle; Ski cross; Snowboard cross; Ice dance=Ice dancing
4: Ski mountaineering; Giant slalom; Aerials; Team pursuit; Mass start
no: Sledding=Sledging>Only if it is luge, bobsleigh or skeleton!`);
  Q('sp-premier', 'sport', 'Name a football club that has played in the Premier League', `
1: Manchester United=Man United=Man Utd=Man U; Manchester City=Man City; Liverpool; Arsenal; Chelsea; Tottenham=Spurs=Tottenham Hotspur
2: Newcastle=Newcastle United; Aston Villa; Everton; West Ham=West Ham United; Leicester=Leicester City; Brighton; Wolves=Wolverhampton; Crystal Palace; Fulham; Brentford; Nottingham Forest=Forest; Bournemouth; Leeds=Leeds United; Southampton; Burnley; Sunderland; Ipswich=Ipswich Town
3: Norwich; Watford; West Brom=West Bromwich Albion=WBA; Stoke=Stoke City; Sheffield United; Middlesbrough; Blackburn=Blackburn Rovers; Bolton=Bolton Wanderers; Wigan=Wigan Athletic; Swansea=Swansea City; Hull=Hull City; Cardiff=Cardiff City; Luton=Luton Town; Huddersfield; Reading; QPR=Queens Park Rangers; Portsmouth; Coventry=Coventry City; Birmingham=Birmingham City; Derby=Derby County; Charlton=Charlton Athletic
4: Sheffield Wednesday; Wimbledon; Oldham=Oldham Athletic; Swindon=Swindon Town; Barnsley; Bradford=Bradford City; Blackpool
no: Real Madrid=Barcelona=Bayern=Bayern Munich=PSG=Juventus=Inter=AC Milan=Ajax=Celtic=Rangers>A big club, but not in the Premier League!;Wrexham=Millwall>Not in the Premier League (yet)!`);
  Q('sp-worldcup', 'sport', 'Name a country that has won the men\'s football World Cup', `
1: Brazil; Argentina; France; Germany; Spain
2: Italy; England
3: Uruguay
no: Netherlands=Holland>So close! They lost 3 finals.;Croatia>Close! Runners-up in 2018.;Portugal>Never won it!;Hungary=Czechoslovakia=Sweden>Runners-up, never winners!;Iceland>Not yet! But what a quarter-final at the Euros in 2016.`);
  Q('sp-nba', 'sport', 'Name an NBA team', `
1: Lakers=Los Angeles Lakers=LA Lakers; Warriors=Golden State=Golden State Warriors; Bulls=Chicago=Chicago Bulls; Celtics=Boston=Boston Celtics
2: Heat=Miami=Miami Heat; Knicks=New York Knicks=New York; Nets=Brooklyn=Brooklyn Nets; Rockets=Houston=Houston Rockets; Spurs=San Antonio=San Antonio Spurs; Mavericks=Mavs=Dallas=Dallas Mavericks; Clippers=LA Clippers; Cavaliers=Cavs=Cleveland; Raptors=Toronto=Toronto Raptors; 76ers=Sixers=Philadelphia; Thunder=Oklahoma City=OKC=Okc Thunder; Suns=Phoenix=Phoenix Suns; Bucks=Milwaukee=Milwaukee Bucks; Nuggets=Denver=Denver Nuggets
3: Jazz=Utah=Utah Jazz; Trail Blazers=Blazers=Portland; Timberwolves=Minnesota=Wolves; Hawks=Atlanta=Atlanta Hawks; Magic=Orlando=Orlando Magic; Pistons=Detroit=Detroit Pistons; Pacers=Indiana=Indiana Pacers; Kings=Sacramento=Sacramento Kings
4: Pelicans=New Orleans; Grizzlies=Memphis; Hornets=Charlotte; Wizards=Washington=Washington Wizards
no: Harlem Globetrotters=Globetrotters>Famous, but not in the NBA!;Seattle SuperSonics=SuperSonics=Sonics>They moved away in 2008 and became the Thunder!`);
  Q('sp-f1', 'sport', 'Name a Formula 1 team (now or in the past)', `
1: Ferrari; Red Bull; Mercedes; McLaren
2: Aston Martin; Alpine; Williams; Haas; Racing Bulls=RB=VCARB; Sauber=Kick Sauber; Audi; Cadillac; Renault; AlphaTauri; Toro Rosso; Alfa Romeo; Lotus
3: Force India; Racing Point; Brawn=Brawn GP; Jordan; Benetton; Tyrrell; Brabham; Minardi; Toyota; Honda; BAR=British American Racing; Jaguar; Caterham; Marussia; Manor; Virgin=Virgin Racing; HRT=Hispania
4: Stewart; Arrows; Ligier; Prost; Super Aguri; Spyker; Midland; March; BRM; Cooper; Vanwall; Maserati; Matra; Wolf; Shadow; Hesketh; Lola; Simtek; Pacific; Forti; Zakspeed; Osella; Toleman; Penske; Surtees; Ensign; Fittipaldi=Copersucar; Lancia; Leyton House; Onyx; Larrousse; Footwork; Coloni
no: Porsche=Lamborghini=Bugatti>Fast cars, but they never had their own F1 team like that!`);
  Q('sp-hosts', 'sport', 'Name a country that has hosted the Summer Olympics', `
1: Greece; USA=United States=United States of America=America=US; United Kingdom=UK=Great Britain=Britain=England; China; Japan; France; Brazil
2: Australia; Spain; Germany; Italy; Mexico; Canada; Russia=Soviet Union=USSR; South Korea=Korea
3: Sweden; Netherlands=Holland; Belgium; Finland
no: Norway>Only the WINTER Olympics (1952 and 1994)!;Switzerland=Austria=Bosnia=Yugoslavia>Only the WINTER Olympics!;Iceland>Not yet!;India>Not yet!;North Korea>Never! Wrong Korea.`);
  Q('sp-position', 'sport', 'Name a position in football (soccer)', `
1: Goalkeeper=Keeper=Goalie=Goal; Defender=Defence=Defense; Midfielder=Midfield; Striker
2: Winger=Left wing=Right wing=Left winger=Right winger; Centre-back=Center back=CB; Full-back; Left-back=LB; Right-back=RB; Forward=Attacker; Wing-back; Attacking midfielder=CAM; Defensive midfielder=CDM; Central midfielder=CM
3: Sweeper; Libero; Playmaker; Centre-forward=Center forward=CF=Number 9; False nine=False 9; Number 10; Box-to-box; Holding midfielder; Target man; Second striker; Inside forward; Stopper; Anchor
4: Regista; Trequartista; Mezzala; Inverted winger; Poacher; Half-back; Deep-lying playmaker; Inverted full-back; Raumdeuter; Enganche; Volante
no: Referee=Coach=Manager>Not a player position!`);
  Q('sp-grandslam', 'sport', 'Name a tennis Grand Slam tournament', `
1: Wimbledon
2: US Open; Australian Open
3: French Open=Roland Garros
no: Indian Wells=Miami Open=Davis Cup=ATP Finals>A big event, but not a Grand Slam!`);

  /* ---------------- Food ---------------- */
  Q('fd-nut', 'food', 'Name a nut', `
1: Peanut; Almond; Walnut; Cashew; Hazelnut
2: Pistachio; Pecan; Macadamia; Brazil nut; Coconut; Chestnut; Pine nut
3: Acorn; Beech nut; Kola nut; Candlenut; Tiger nut; Hickory nut; Butternut; Betel nut=Areca nut; Ginkgo nut; Shea nut
4: Pili nut; Baru nut; Bunya nut; Mongongo; Sapucaia; Paradise nut; Breadnut; Heartnut; Chinquapin
no: Nutmeg>A spice, not a nut!;Doughnut=Donut>Ha! Nice try.;Water chestnut>That is a vegetable!`);

  /* ---------------- Movies, TV and games ---------------- */
  Q('sc-pixar', 'screen', 'Name a Pixar movie', `
1: Toy Story; Cars; Finding Nemo; Inside Out; Up; Coco; The Incredibles=Incredibles
2: Toy Story 2; Toy Story 3; Toy Story 4; Toy Story 5; Monsters Inc=Monsters, Inc.; Ratatouille; WALL-E=Wall e; Brave; Finding Dory; Incredibles 2; Cars 2; Cars 3; Inside Out 2; Luca; Turning Red; Soul; Elemental; Monsters University
3: A Bug's Life=Bugs Life; The Good Dinosaur=Good Dinosaur; Onward; Lightyear; Elio; Hoppers
no: Shrek=Madagascar=Kung Fu Panda=How to Train Your Dragon>That is DreamWorks, not Pixar!;Frozen=Moana=Zootopia=Encanto=Tangled=The Lion King=Lion King=Wish>That is Disney, but not Pixar!;Minions=Despicable Me=Sing>That is Illumination, not Pixar!`);
  Q('sc-console', 'games', 'Name a video game console', `
1: PlayStation=PS1; PlayStation 5=PS5=PS5 Pro; PlayStation 4=PS4; Nintendo Switch=Switch=Switch OLED; Xbox
2: Nintendo Switch 2=Switch 2; Xbox One; Xbox 360; Xbox Series X=Series X; Xbox Series S=Series S; PlayStation 3=PS3; PlayStation 2=PS2; Wii; Wii U; Nintendo 64=N64; GameCube; Game Boy; Nintendo DS=DS; Nintendo 3DS=3DS=New 3DS; Steam Deck; PSP=PlayStation Portable; Game Boy Advance=GBA; NES=Nintendo Entertainment System; SNES=Super Nintendo
3: PS Vita=PlayStation Vita=Vita; Mega Drive=Sega Genesis=Genesis=Sega Mega Drive; Dreamcast; Sega Saturn=Saturn; Master System; Game Gear; Atari 2600=Atari; Game Boy Color; Nintendo 2DS=2DS; Switch Lite; Meta Quest=Oculus Quest=Quest; Famicom
4: Virtual Boy; Neo Geo; TurboGrafx-16=PC Engine; Atari Jaguar=Jaguar; Atari Lynx=Lynx; 3DO; Ouya; Intellivision; ColecoVision; Magnavox Odyssey=Odyssey; Sega CD; 32X; Game & Watch=Game and Watch; DSi; WonderSwan; N-Gage; Pippin; Steam Machine; ROG Ally; Playdate; Evercade; Analogue Pocket; Vectrex; CD-i; PlayStation Portal
no: PC=Computer=Laptop=iPad=Phone>You can play games on it, but it is not a console!`);
  Q('sc-mario', 'games', 'Name a character from the Mario games', `
1: Mario; Luigi; Princess Peach=Peach; Bowser; Yoshi; Toad
2: Wario; Waluigi; Daisy=Princess Daisy; Rosalina; Donkey Kong=DK; Diddy Kong; Koopa Troopa=Koopa; Goomba; Boo; Shy Guy; Bowser Jr=Bowser Junior=Baby Bowser; Toadette; Birdo; King Boo; Dry Bones; Piranha Plant; Bob-omb; Chain Chomp; Lakitu; Kamek
3: Thwomp; Blooper; Cheep Cheep; Hammer Bro=Hammer Bros; Petey Piranha; Pauline; Funky Kong; Cranky Kong; Dixie Kong; Nabbit; Toadsworth; Professor E. Gadd=E Gadd; Captain Toad; Baby Mario; Baby Luigi; Baby Peach; Metal Mario; Dry Bowser; Wiggler; Monty Mole; Spiny; Buzzy Beetle; Bullet Bill; Banzai Bill; Magikoopa; Koopalings; Larry=Larry Koopa; Morton=Morton Koopa; Wendy=Wendy O. Koopa; Iggy=Iggy Koopa; Roy=Roy Koopa; Lemmy=Lemmy Koopa; Ludwig=Ludwig von Koopa; Cappy; Pom Pom; Boom Boom; Fawful; Luma; Paratroopa=Koopa Paratroopa; Pokey; Fuzzy
4: Tatanga; Wart; Mouser; Cackletta; Count Bleck; Dimentio; Geno; Mallow; Smithy; Kammy Koopa; Foreman Spike; Prince Florian; Goombella; Vivian; Bombette; Kooper; Parakarry; Lady Bow; Watt; Sushie; Lakilester; Admiral Bobbery; Flurrie; Ms. Mowz; Olivia; Huey; Lubba
no: Link=Zelda=Kirby=Pikachu=Sonic>Nintendo (or Sega), but not from the Mario games!`);
  Q('sc-ghibli', 'screen', 'Name a Studio Ghibli film', `
1: Spirited Away; My Neighbor Totoro=Totoro=My Neighbour Totoro; Howl's Moving Castle; Ponyo
2: Kiki's Delivery Service; Princess Mononoke; Castle in the Sky=Laputa; The Boy and the Heron; Arrietty=The Secret World of Arrietty; Porco Rosso; Grave of the Fireflies; The Wind Rises; Whisper of the Heart; When Marnie Was There; The Cat Returns
3: Nausicaä of the Valley of the Wind=Nausicaä; Pom Poko; Only Yesterday; The Tale of the Princess Kaguya=Princess Kaguya; From Up on Poppy Hill; Tales from Earthsea; Earwig and the Witch; My Neighbors the Yamadas; Ocean Waves; The Red Turtle
no: Your Name=Suzume=Weathering with You>Beautiful, but that is not Studio Ghibli!;Akira=Pokemon=Naruto=Demon Slayer>Anime, but not Studio Ghibli!`);
  Q('sc-hp', 'screen', 'Name a Harry Potter character', `
1: Harry Potter=Harry; Hermione=Hermione Granger; Ron=Ron Weasley; Dumbledore=Albus Dumbledore; Voldemort=Lord Voldemort=Tom Riddle=You know who=He who must not be named; Hagrid
2: Snape=Severus Snape; Draco=Draco Malfoy=Malfoy; Dobby; Sirius=Sirius Black; Neville=Neville Longbottom; Ginny=Ginny Weasley; Fred=Fred Weasley; George=George Weasley; Luna=Luna Lovegood; McGonagall=Professor McGonagall; Hedwig; Bellatrix=Bellatrix Lestrange; Lupin=Remus Lupin; Dudley=Dudley Dursley; Vernon Dursley=Uncle Vernon=Vernon; Petunia Dursley=Aunt Petunia=Petunia; Cedric=Cedric Diggory; Lucius=Lucius Malfoy; Molly Weasley=Mrs Weasley; Arthur Weasley=Mr Weasley; Percy=Percy Weasley; Umbridge=Dolores Umbridge; Quirrell; Lockhart=Gilderoy Lockhart; Moaning Myrtle=Myrtle; Nearly Headless Nick; Wormtail=Peter Pettigrew; Cho=Cho Chang; Fleur=Fleur Delacour; Krum=Viktor Krum; Filch=Argus Filch; Crookshanks; Scabbers; Fawkes; Buckbeak; Kreacher; Mad-Eye Moody=Moody=Alastor Moody; Tonks=Nymphadora Tonks; Bill Weasley=Bill; Charlie Weasley=Charlie; Lily Potter; James Potter; Slughorn=Horace Slughorn; Grindelwald=Gellert Grindelwald; Nagini; Aragog; Fluffy; Dean Thomas; Seamus=Seamus Finnigan
3: Kingsley Shacklebolt=Kingsley; Cornelius Fudge=Fudge; Rufus Scrimgeour; Lavender Brown; Parvati Patil=Parvati; Padma Patil=Padma; Oliver Wood; Lee Jordan; Angelina Johnson; Katie Bell; Colin Creevey; Ernie Macmillan; Crabbe; Goyle; Pansy Parkinson; Blaise Zabini; Narcissa Malfoy=Narcissa; Fenrir Greyback=Greyback; Barty Crouch; Trelawney=Sybill Trelawney; Flitwick; Professor Sprout=Sprout; Madam Pomfrey; Madam Hooch; Ollivander; Griphook; Peeves; Bloody Baron; Fat Lady; Grawp; Firenze; Winky; Aberforth Dumbledore=Aberforth; Ariana Dumbledore; Xenophilius Lovegood; Rita Skeeter; Mundungus Fletcher; Madame Maxime; Karkaroff=Igor Karkaroff; Newt Scamander; Scorpius Malfoy; Albus Severus Potter; Teddy Lupin; Rose Weasley; Cormac McLaggen; Romilda Vane; Stan Shunpike; Errol; Pigwidgeon; Norbert; Trevor; Mrs Norris; Nicolas Flamel; Godric Gryffindor; Helga Hufflepuff; Rowena Ravenclaw; Salazar Slytherin; The Sorting Hat
4: Grey Lady; Fat Friar; Gregorovitch; Pius Thicknesse; Yaxley; Dolohov; Rodolphus Lestrange; Alecto Carrow; Amycus Carrow; Theodore Nott; Millicent Bulstrode; Bane; Ronan; Magorian; Grubbly-Plank; Charity Burbage; Frank Longbottom; Alice Longbottom; Augusta Longbottom; Ted Tonks; Andromeda Tonks; Regulus Black; Walburga Black; Phineas Nigellus; Merope Gaunt; Marvolo Gaunt; Morfin Gaunt; Hepzibah Smith; Hokey; Kendra Dumbledore; Bathilda Bagshot; Dedalus Diggle; Arabella Figg=Mrs Figg; Amos Diggory; Ludo Bagman; Bertha Jorkins; Marcus Flint; Dennis Creevey; Ernie Prang; Mafalda Hopkirk; Dirk Cresswell; Hannah Abbott; Justin Finch-Fletchley; Zacharias Smith; Marietta Edgecombe; Michael Corner; Terry Boot`);
  Q('sc-minecraft', 'games', 'Name a mob in Minecraft', `
1: Creeper; Zombie; Skeleton; Enderman; Spider; Pig; Cow; Sheep; Chicken; Villager
2: Ender Dragon; Wither; Witch; Slime; Blaze; Ghast; Iron Golem; Wolf=Dog; Cat; Horse; Axolotl; Bee; Warden; Phantom; Drowned; Piglin; Zombified Piglin=Zombie Pigman; Squid; Fox; Panda; Polar Bear; Parrot; Rabbit=Bunny; Llama; Snow Golem=Snowman; Pillager; Wither Skeleton; Zombie Villager; Cave Spider; Magma Cube; Goat; Frog; Turtle; Dolphin; Camel; Sniffer; Armadillo; Allay; Silverfish; Bat
3: Husk; Stray; Shulker; Guardian; Elder Guardian; Endermite; Hoglin; Strider; Breeze; Ocelot; Donkey; Mule; Mooshroom; Cod; Salmon; Pufferfish; Tropical Fish; Wandering Trader; Evoker; Vindicator; Vex; Ravager; Piglin Brute; Glow Squid; Tadpole; Bogged; Creaking; Happy Ghast; Copper Golem; Trader Llama; Baby Zombie
4: Zoglin; Illusioner; Skeleton Horse; Zombie Horse; Giant; Ghastling; Nautilus; Zombie Nautilus; Parched; Camel Husk; Killer Bunny
no: Steve=Alex>That is the player, not a mob!;Herobrine>Only a legend!`);
  Q('sc-princess', 'screen', 'Name a Disney princess (or queen)', `
1: Cinderella; Ariel=The Little Mermaid; Belle; Snow White; Jasmine; Rapunzel
2: Aurora=Sleeping Beauty; Mulan; Pocahontas; Tiana; Moana; Merida; Elsa; Anna
3: Raya; Vanellope; Sofia=Sofia the First; Elena=Elena of Avalor; Kida; Queen Iduna=Iduna
4: Eilonwy; Princess Leia=Leia; Giselle; Melody; Atta; Dot; Tiger Lily
no: Fiona>That is Shrek, not Disney!;Peach=Daisy=Zelda>That is Nintendo, not Disney!;Asha=Mirabel=Esmeralda=Meg=Megara>A Disney hero, but not a princess!`);
  Q('sc-frozen', 'screen', 'Name a character from Frozen or Frozen II', `
1: Elsa; Anna; Olaf
2: Kristoff; Sven=Reindeer; Hans=Prince Hans; The trolls
3: Marshmallow; Oaken; Duke of Weselton=Duke; Grand Pabbie=Pabbie; Bruni; Snowgies; Nokk; Bulda
4: Iduna=Queen Iduna; Agnarr=King Agnarr; Gale; Honeymaren; Ryder; Lieutenant Mattias=Mattias; Yelana; Kai; Gerda; Earth Giants
no: Rapunzel>She is from Tangled (but she is hiding at Anna's coronation)!`);

  /* ---------------- Music ---------------- */
  Q('mu-beatles', 'music', 'Name a member of the Beatles (ever)', `
1: John Lennon=Lennon=John; Paul McCartney=McCartney=Paul
2: Ringo Starr=Ringo; George Harrison=Harrison=George
4: Pete Best; Stuart Sutcliffe
no: Yoko Ono=Yoko>Married to John, but not a Beatle!;Mick Jagger=Elvis>Not a Beatle!`);
  Q('mu-swift', 'music', 'Name a Taylor Swift album', `
1: 1989; Lover; Midnights; Red
2: Reputation; Folklore; Evermore; Fearless; The Tortured Poets Department=TTPD=Tortured Poets Department; The Life of a Showgirl=Life of a Showgirl=Showgirl; Speak Now
3: Taylor Swift=Debut
no: Shake It Off=Love Story=Anti-Hero=Cruel Summer=Blank Space>That is a song, not an album!`);
  Q('mu-eurovision', 'music', 'Name a country that has won Eurovision', `
1: Sweden; Ireland; Ukraine; Italy
2: United Kingdom=UK=Great Britain=Britain; France; Netherlands=Holland; Israel; Norway; Denmark; Finland; Switzerland; Austria; Germany; Portugal; Bulgaria
3: Luxembourg; Spain; Russia; Serbia; Greece; Estonia; Latvia; Turkey=Türkiye; Azerbaijan; Belgium
4: Yugoslavia; Monaco
no: Iceland>Never! So close in 1999 and 2009 (second place both times).;Australia>They take part, but have never won!;Poland=Hungary=Croatia=Malta=Cyprus=Lithuania=Moldova=Romania=Albania=Armenia=Georgia>Never won (yet)!`);
  Q('mu-bts', 'music', 'Name a member of BTS', `
1: Jungkook=Jeon Jungkook; V=Taehyung=Kim Taehyung
2: Jimin=Park Jimin; Jin=Kim Seokjin=Seokjin; Suga=Min Yoongi=Yoongi=Agust D
3: RM=Kim Namjoon=Namjoon=Rap Monster; J-Hope=Jhope=Jung Hoseok=Hoseok
no: Lisa=Jennie=Rose=Jisoo>That is BLACKPINK!;Bang Si-hyuk>He made the group, but he is not in it!`);

  /* ---------------- Iceland ---------------- */
  Q('is-town', 'iceland', 'Name a town or village in Iceland', `
1: Reykjavík; Akureyri; Kópavogur; Hafnarfjörður; Garðabær; Keflavík; Selfoss; Álftanes; Mosfellsbær
2: Reykjanesbær; Akranes; Ísafjörður; Egilsstaðir; Vestmannaeyjar=Westman Islands=Heimaey=Eyjar; Húsavík; Hveragerði; Borgarnes; Grindavík; Seltjarnarnes; Höfn; Vík=Vík í Mýrdal; Njarðvík; Sauðárkrókur; Siglufjörður
3: Dalvík; Stykkishólmur; Ólafsvík; Hella; Hvolsvöllur; Þorlákshöfn; Neskaupstaður; Seyðisfjörður; Grundarfjörður; Blönduós; Hólmavík; Patreksfjörður; Bolungarvík; Eskifjörður; Reyðarfjörður; Fáskrúðsfjörður; Ólafsfjörður; Hvammstangi; Sandgerði; Garður; Vogar; Kirkjubæjarklaustur=Klaustur; Flúðir; Laugarvatn; Hofsós; Djúpivogur; Vopnafjörður; Skagaströnd; Búðardalur; Flateyri; Eyrarbakki; Stokkseyri; Hrísey; Grímsey; Reykholt; Hellissandur
4: Raufarhöfn; Þórshöfn; Kópasker; Þingeyri; Suðureyri; Tálknafjörður; Bíldudalur; Súðavík; Grenivík; Stöðvarfjörður; Breiðdalsvík; Rif; Varmahlíð; Reykjahlíð; Bakkafjörður; Borgarfjörður eystri; Hvanneyri; Bifröst; Reykhólar; Drangsnes; Norðurfjörður; Hauganes; Árskógssandur; Hallormsstaður; Skógar; Arnarstapi; Hellnar
no: Þingvellir=Gullfoss=Geysir>A famous place, but nobody lives there!`);
  Q('is-volcano', 'iceland', 'Name a volcano in Iceland', `
1: Hekla; Katla; Eyjafjallajökull; Fagradalsfjall
2: Grímsvötn; Askja; Krafla; Bárðarbunga; Snæfellsjökull; Öræfajökull; Laki=Lakagígar; Eldfell; Sundhnúkur=Sundhnúksgígar; Litli-Hrútur; Surtsey; Hengill; Geldingadalir
3: Herðubreið; Helgafell; Keilir; Hverfjall=Hverfell; Þorbjörn; Torfajökull; Tindfjallajökull; Kverkfjöll; Þeistareykir; Brennisteinsfjöll; Eldey; Kerið; Grábrók; Hofsjökull; Snæfell; Krýsuvík; Reykjanes; Svartsengi; Leirhnjúkur; Víti; Hrómundartindur
4: Esja; Ljósufjöll; Fremrinámur; Eldvörp; Kolbeinsey; Syrtlingur; Jólnir; Þórðarhyrna; Hamarinn; Vatnafjöll; Prestahnúkur; Kerlingarfjöll
no: Vesuvius=Etna=Fuji=Mount Fuji=Krakatoa=Kilauea=Mauna Loa=Stromboli>A volcano, but not in Iceland!`);
  Q('is-glacier', 'iceland', 'Name a glacier in Iceland', `
1: Vatnajökull; Langjökull; Eyjafjallajökull; Snæfellsjökull
2: Mýrdalsjökull; Hofsjökull; Sólheimajökull; Drangajökull
3: Þórisjökull; Tungnafellsjökull; Eiríksjökull; Breiðamerkurjökull; Skaftafellsjökull; Svínafellsjökull; Fjallsjökull; Öræfajökull; Tindfjallajökull; Torfajökull; Okjökull=Ok; Falljökull; Gígjökull; Kötlujökull; Skeiðarárjökull; Heinabergsjökull; Hoffellsjökull
4: Þrándarjökull; Hrútfellsjökull=Hrútfell; Kaldaklofsjökull; Brúarjökull; Dyngjujökull; Köldukvíslarjökull; Tungnaárjökull; Síðujökull; Skálafellsjökull; Kvíárjökull; Virkisjökull; Morsárjökull; Geitlandsjökull
no: Jökulsárlón>That is the glacier LAGOON (a lake)!
strip: jokull$`);
  Q('is-waterfall', 'iceland', 'Name a waterfall in Iceland', `
1: Gullfoss; Seljalandsfoss; Skógafoss; Dettifoss; Goðafoss
2: Svartifoss; Glymur; Háifoss; Hraunfossar; Dynjandi; Kirkjufellsfoss; Öxarárfoss; Gljúfrabúi; Barnafoss
3: Aldeyjarfoss; Hengifoss; Brúarfoss; Faxi; Kvernufoss; Selfoss; Hjálparfoss; Fagrifoss; Gluggafoss; Litlanesfoss; Sigöldufoss; Ófærufoss; Rjúkandi; Hafragilsfoss; Morsárfoss; Stjórnarfoss; Þórufoss; Bjarnarfoss; Svöðufoss; Kolugljúfur; Írafoss; Hundafoss; Systrafoss; Gufufoss; Fardagafoss; Klifbrekkufossar
4: Þjófafoss; Urriðafoss; Hverfandi; Dynkur; Hrafnabjargafoss
no: Niagara Falls=Niagara=Victoria Falls=Angel Falls>A waterfall, but not in Iceland!;Geysir=Strokkur>That is a hot spring that shoots UP!`);
  Q('is-yule', 'iceland', 'Name one of the 13 Icelandic Yule Lads (jólasveinar)', `
1: Stekkjastaur=Sheep-Cote Clod=Sheep Cote Clod; Stúfur=Stubby; Kertasníkir=Candle-Stealer=Candle Stealer=Candle Beggar; Hurðaskellir=Door-Slammer=Door Slammer; Skyrgámur=Skyr-Gobbler=Skyr Gobbler
2: Gluggagægir=Window-Peeper=Window Peeper; Ketkrókur=Meat-Hook=Meat Hook; Þvörusleikir=Spoon-Licker=Spoon Licker; Pottaskefill=Pottasleikir=Pot-Scraper=Pot Scraper; Askasleikir=Bowl-Licker=Bowl Licker; Bjúgnakrækir=Sausage-Swiper=Sausage Swiper=Sausage Stealer; Giljagaur=Gully Gawk
3: Gáttaþefur=Doorway-Sniffer=Doorway Sniffer=Door Sniffer
no: Grýla>That is their mum!;Leppalúði>That is their dad!;Jólakötturinn=Yule Cat=Christmas Cat>That is their cat!;Santa=Santa Claus=Father Christmas=Jólasveinninn>Not one of the 13!`);
  Q('is-president', 'iceland', 'Name a President of Iceland (they live at Bessastaðir, on Álftanes!)', `
1: Guðni Th. Jóhannesson=Guðni=Guðni Jóhannesson; Halla Tómasdóttir=Halla; Vigdís Finnbogadóttir=Vigdís; Ólafur Ragnar Grímsson=Ólafur Ragnar=Ólafur
2: Kristján Eldjárn=Kristján
3: Ásgeir Ásgeirsson=Ásgeir; Sveinn Björnsson=Sveinn
no: Bjarni Benediktsson=Katrín Jakobsdóttir=Kristrún Frostadottir=Sigmundur Davíð=Davíð Oddsson=Davíð Oddsson>A prime minister, not a president!`);
  Q('is-music', 'iceland', 'Name an Icelandic singer, band or rapper', `
1: Björk; Of Monsters and Men; Sigur Rós; Laufey; Kaleo; Hatari; Daði Freyr=Daði og Gagnamagnið
2: Ásgeir=Ásgeir Trausti; Emilíana Torrini; Bríet; Aron Can; Herra Hnetusmjör; Birnir; Jón Jónsson; Friðrik Dór; Páll Óskar; GDRN; Una Torfa; Patrik=Prettyboitjokko; Floni; Emmsjé Gauti; Bubbi=Bubbi Morthens; VÆB; Diljá; Jóhanna Guðrún=Yohanna; Ólafur Arnalds; Svala; Sálin hans Jóns míns=Sálin; Stuðmenn; Retro Stefson; Jói Pé og Króli=Jói Pé=Króli; ClubDub; Reykjavíkurdætur=Daughters of Reykjavík; Systur; Mugison; Hjálmar
3: Sugarcubes=Sykurmolarnir; GusGus; Múm; FM Belfast; Hjaltalín; Mammút; Úlfur Úlfur; Valdimar; Nýdönsk; Ensími; Megas; Ragnhildur Gísladóttir; Víkingur Ólafsson=Víkingur Heiðar; Hildur Guðnadóttir; Amiina; Sólstafir; Skálmöld; Agent Fresco; Kælan Mikla; Sykur; Elín Hall; Sigga Beinteins; Stjórnin; Írafár; Land og synir; Skítamórall; Í svörtum fötum; Á móti sól; Jónsi
4: Lay Low; Ólöf Arnalds; Benni Hemm Hemm; Sóley; Snorri Helgason; JFDR; Samaris; Vök; Árstíðir; Dimma; HAM; Trúbrot; Hljómar; Brimkló; Spilverk þjóðanna; Mezzoforte; Todmobile; Quarashi; XXX Rottweiler hundar; Gísli Pálmi; Erpur=Blaz Roca; Cell7; Sturla Atlas; Joey Christ; Huginn; Daniil; Issi; Hafdís Huld; Nylon`);
  Q('is-club', 'iceland', 'Name an Icelandic football club', `
1: KR; Valur; FH; Breiðablik; Víkingur=Víkingur Reykjavík; Stjarnan; Álftanes=UMFA
2: ÍA=Skagamenn; KA; Fram; Fylkir; ÍBV; Keflavík; Þór=Þór Akureyri; HK; Grindavík; Leiknir=Leiknir Reykjavík; Afturelding; Vestri; Grótta; Selfoss; Þróttur; Fjölnir; ÍR; Haukar; Njarðvík
3: Völsungur; Víkingur Ólafsvík; Dalvík=Dalvík/Reynir; Höttur; Ægir; Augnablik; KF; Tindastóll; Kórdrengir; Magni; Sindri; Kári; Reynir Sandgerði; Víðir; Þróttur Vogum; KFA; Hamar; Kormákur; Elliði; Árbær; KV; Hvíti riddarinn; Ýmir; Leiknir Fáskrúðsfjörður
4: Fjarðabyggð; Einherji; KFG; Skallagrímur; Snæfell; Hörður; Hrunamenn; Uppsveitir; Léttir; KH; Afríka; Vatnaliljur; Stokkseyri; Berserkir
no: Iceland>That is the national team!`);
  Q('is-mammal', 'iceland', 'Name a wild mammal that lives in Iceland or in the sea around it', `
1: Arctic fox=Fox=Refur=Tofa; Seal=Selur; Whale=Hvalur; Reindeer=Hreindýr
2: Mink=Minkur; Mouse=Mús=Wood mouse=Field mouse=Hagamús; Humpback whale=Humpback=Hnúfubakur; Minke whale=Hrefna; Orca=Killer whale=Háhyrningur; Rat=Brown rat=Rotta; Rabbit=Kanína; Dolphin=Höfrungur; Polar bear=Ísbjörn
3: Harbour seal=Harbor seal=Landselur; Grey seal=Gray seal=Útselur; Blue whale=Steypireyður; Fin whale=Langreyður; Sperm whale=Búrhvalur; Pilot whale=Grindhvalur; Harbour porpoise=Porpoise=Hnísa; White-beaked dolphin=Hnýðingur; House mouse=Húsamús
4: Harp seal=Vodusselur; Hooded seal=Blöðruselur; Ringed seal=Hringanóri; Bearded seal=Kampselur; Sei whale=Sandreyður; Northern bottlenose whale=Andarnefja; Beluga=Mjaldur; Narwhal=Náhvalur; White-sided dolphin=Leiftur; Walrus=Rostungur
no: Puffin=Lundi=Eider=Raven>That is a bird, not a mammal!;Icelandic horse=Horse=Sheep=Cow=Dog=Cat>Not wild, it lives on a farm or at home!;Snake=Squirrel=Hedgehog=Deer=Wolf=Bear>Not in Iceland!`);
  Q('is-bird', 'iceland', 'Name a bird that lives in Iceland (English or Icelandic)', `
1: Puffin=Lundi; Arctic tern=Tern=Kria; Raven=Hrafn; Gull=Seagull=Mafur; Whooper swan=Swan=Alft; Eider=Eider duck=Aedarfugl=Aedur; Duck=Ond; Goose=Gaes
2: Ptarmigan=Rjupa; Gyrfalcon=Falcon=Falki; Golden plover=Plover=Loa=Heidloa; Snipe=Hrossagaukur; Redwing=Skogarthrostur=Throstur; White-tailed eagle=Eagle=Haforn; Fulmar=Fyll; Gannet=Sula; Guillemot=Langvia; Razorbill=Alka; Kittiwake=Rita; Great skua=Skua=Skumur; Snow bunting=Snjotittlingur; Wren=Musarrindill; Greylag goose=Gragaes; Mallard=Stokkond; Oystercatcher=Tjaldur; Starling=Stari; Black guillemot=Teista
3: Merlin=Smyrill; Arctic skua=Kjoi; Whimbrel=Spoi; Black-tailed godwit=Godwit=Jadrakan; Redshank=Stelkur; Dunlin=Louthraell; Purple sandpiper=Sendlingur; Ringed plover=Sandloa; Meadow pipit=Thufutittlingur; White wagtail=Wagtail=Mariuerla; Short-eared owl=Owl=Brandugla; Red-necked phalarope=Phalarope=Odinshani; Slavonian grebe=Horned grebe=Grebe=Florgodi; Barrow's goldeneye=Husond; Harlequin duck=Straumond; Long-tailed duck=Havella; Great black-backed gull=Svartbakur; Herring gull=Silfurmafur; Lesser black-backed gull=Silamafur; Black-headed gull=Hettumafur; Glaucous gull=Hvitmafur; Great northern diver=Common loon=Loon=Himbrimi; Red-throated diver=Red-throated loon=Lomur; Shag=Toppskarfur; Cormorant=Dilaskarfur; Tufted duck=Skufond; Scaup=Duggond; Wigeon=Raudhofdaond; Teal=Urtond; Redpoll=Audnutittlingur; Goldcrest=Glokollur; Blackbird=Svartthrostur; Pink-footed goose=Heidagaes; Rock dove=Pigeon=Dufa=Bjargdufa; House sparrow=Sparrow=Graspor; Brent goose=Margaes
4: Little auk=Haftyrdill; Manx shearwater=Shearwater=Skrofa; Storm petrel=Stormsvala; Leach's petrel=Sjosvala; Gadwall=Gargond; Shoveler=Skeidond; Pintail=Grafond; Common scoter=Scoter=Hrafnsond; Red-breasted merganser=Merganser=Toppond; Goosander=Gulond; Grey phalarope=Thorshani; Sanderling=Sanderla; Knot=Raudbrystingur; Turnstone=Tildra; Brunnich's guillemot=Stuttnefja; Iceland gull=Bjartmafur; Common gull=Stormmafur; Great auk=Geirfugl; Snowy owl=Snaeugla; Long-eared owl=Eyrugla; Crossbill=Krossnefur; Barnacle goose=Helsingi
no: Penguin>Only at the South Pole!;Parrot=Flamingo=Ostrich=Peacock>Not in Iceland (except in a zoo)!`);
  Q('is-mountain', 'iceland', 'Name a mountain in Iceland', `
1: Esja; Hekla; Kirkjufell; Herðubreið; Hvannadalshnúkur
2: Keilir; Snæfell; Úlfarsfell; Helgafell; Akrafjall; Vífilsfell; Hengill; Baula; Vestrahorn; Eystrahorn; Súlur; Hlíðarfjall; Bláfjöll; Skálafell; Botnssúlur; Þorbjörn; Ingólfsfjall; Lómagnúpur; Búlandstindur; Kerlingarfjöll; Móskarðshnúkar; Mælifell; Snæfellsjökull
3: Kaldbakur; Kerling; Strútur; Hrútfell; Bláhnúkur; Brennisteinsalda; Jarlhettur; Tindfjöll; Þríhyrningur; Dyrfjöll; Hólmatindur; Bjólfur; Kistufell; Hafnarfjall; Skarðsheiði; Ármannsfell; Hrafnabjörg; Búrfell; Grímannsfell; Reynisfjall; Pétursey; Heimaklettur; Eldfell; Sveifluháls; Trölladyngja; Arnarfell; Eyjafjallajökull
4: Kverkfjöll; Dyngjufjöll; Sveinstindur; Þverártindsegg; Hrútsfjallstindar; Kristínartindar; Miðfellstindur; Kálfstindar; Lambafell; Vörðufell
no: Everest=Mount Everest=Matterhorn=Kilimanjaro=Mont Blanc>A mountain, but not in Iceland!`);
  Q('is-lake', 'iceland', 'Name a lake or pond in Iceland', `
1: Þingvallavatn=Þingvellir; Mývatn; Jökulsárlón; Tjörnin=The Pond
2: Lögurinn=Lagarfljót; Þórisvatn; Kleifarvatn; Hvítárvatn; Öskjuvatn; Elliðavatn; Laugarvatn; Kerið; Hvaleyrarvatn; Reynisvatn; Rauðavatn; Úlfljótsvatn; Skorradalsvatn; Bessastaðatjörn; Vífilsstaðavatn; Fjallsárlón; Hafravatn; Meðalfellsvatn; Apavatn; Langisjór; Blue Lagoon=Bláa lónið
3: Hópið=Hóp; Frostastaðavatn; Ljósavatn; Hreðavatn; Hagavatn; Sigöldulón; Breiðárlón; Svínavatn; Mjóavatn; Grænavatn; Urriðavatn; Ástjörn; Hlíðarvatn; Sandvatn; Blöndulón; Hálslón; Kvíslavatn; Vesturhópsvatn; Miklavatn; Vatnshlíðarvatn
4: Arnarvatn; Veiðivötn; Gíslholtsvatn`);

  /* ---------------- Better-known niche ones (2026-12): short lists you can know all of ---------------- */
  /* Movies, TV and books */
  Q('k-dwarfs', 'screen', 'Name one of the seven dwarfs in Snow White', `
1: Dopey; Grumpy
2: Happy; Sleepy
3: Doc; Sneezy
4: Bashful
no: Snow White>She's not a dwarf!;Sneaky=Smiley=Lazy>Not one of the seven!`);
  Q('k-weasley', 'books', 'Name one of the seven Weasley children in Harry Potter', `
1: Ron=Ronald; Ginny=Ginevra
2: Fred; George
3: Percy
4: Bill=William; Charlie=Charles
no: Arthur=Molly>That is their dad or mum!;Hermione>She married into the family later!`);
  Q('k-horcrux', 'books', 'Name one of Voldemort\'s seven Horcruxes', `
1: Nagini=Snake; Tom Riddle's diary=Diary=Riddle's diary
2: Harry Potter=Harry; Slytherin's locket=Locket; Hufflepuff's cup=Cup
3: Ravenclaw's diadem=Diadem
4: Marvolo Gaunt's ring=Gaunt's ring=Ring=Resurrection Stone
no: Elder Wand=Wand=Invisibility Cloak=Cloak>That is a Deathly Hallow, not a Horcrux!`);
  Q('k-hogwarts', 'books', 'Name a Hogwarts house or one of its founders', `
1: Gryffindor; Slytherin
2: Hufflepuff; Ravenclaw
3: Godric Gryffindor; Salazar Slytherin
4: Helga Hufflepuff; Rowena Ravenclaw`);
  Q('k-spells', 'books', 'Name a spell from Harry Potter', `
1: Expelliarmus; Wingardium Leviosa; Avada Kedavra; Expecto Patronum
2: Lumos; Alohomora; Accio; Stupefy; Crucio; Imperio; Obliviate; Petrificus Totalus
3: Riddikulus; Sectumsempra; Nox; Reparo; Protego; Incendio; Levicorpus; Morsmordre; Sonorus; Episkey; Aguamenti; Silencio; Finite Incantatem=Finite; Confundo; Diffindo; Engorgio; Reducio; Legilimens; Muffliato
4: Rictusempra; Tarantallegra; Serpensortia; Orchideous; Quietus; Specialis Revelio; Densaugeo; Furnunculus; Impedimenta; Reducto; Scourgify; Point Me; Anapneo; Deletrius; Prior Incantato; Piertotum Locomotor; Fidelius; Homenum Revelio; Langlock; Liberacorpus; Locomotor Mortis; Mobilicorpus; Obscuro; Oppugno; Relashio; Tergeo; Waddiwasi; Geminio; Glisseo; Brackium Emendo; Rennervate=Ennervate; Avis; Colloportus; Descendo; Duro; Evanesco; Expulso; Ferula; Flagrate; Meteolojinx Recanto`);
  Q('k-fellowship', 'books', 'Name a member of the Fellowship of the Ring', `
1: Frodo=Frodo Baggins; Gandalf; Aragorn=Strider
2: Legolas; Gimli; Sam=Samwise=Samwise Gamgee
3: Boromir; Merry=Meriadoc
4: Pippin=Peregrin
no: Bilbo=Bilbo Baggins>He stayed in Rivendell!;Gollum=Smeagol>He followed them, but he wasn't a member!;Faramir>That is Boromir's brother!`);
  Q('k-hobbit-dwarfs', 'books', 'Name one of the 13 dwarves in The Hobbit', `
1: Thorin=Thorin Oakenshield
2: Balin; Kili; Fili
3: Bombur; Dwalin; Gloin=Glóin; Bofur
4: Oin=Óin; Dori; Nori; Ori; Bifur
no: Gimli>He is Gloin's son, and he wasn't on that trip!;Bilbo>He's the hobbit!`);
  Q('k-stark', 'screen', 'Name a member of the Stark family in Game of Thrones', `
1: Arya; Jon Snow=Jon; Sansa; Ned=Eddard
2: Bran=Brandon; Robb; Catelyn=Cat
3: Rickon; Lyanna
4: Benjen; Rickard; Lyarra
no: Theon>He grew up with them, but he's a Greyjoy!`);
  Q('k-houses-got', 'screen', 'Name a great house of Westeros from Game of Thrones', `
1: Stark; Lannister; Targaryen
2: Baratheon; Greyjoy; Tyrell
3: Martell; Tully; Bolton; Frey
4: Arryn; Mormont; Tarly; Umber; Karstark; Hightower; Velaryon; Reed; Florent; Redwyne; Dayne; Manderly; Royce; Blackwood; Bracken`);
  Q('k-friends', 'screen', 'Name one of the six friends in Friends', `
1: Ross=Ross Geller; Rachel=Rachel Green; Joey=Joey Tribbiani; Chandler=Chandler Bing
2: Monica=Monica Geller; Phoebe=Phoebe Buffay
no: Gunther=Janice=Mike=Emily=Ben=Carol=Susan>Not one of the six friends!`);
  Q('k-simpsons', 'screen', 'Name a member of the Simpson family', `
1: Homer=Homer Simpson; Bart; Lisa; Marge
2: Maggie; Grampa=Abe=Abraham=Grandpa=Grandpa Simpson; Santa's Little Helper
3: Snowball=Snowball II; Mona; Patty; Selma
4: Herb=Herbert Powell; Jacqueline=Jacqueline Bouvier; Ling; Cyrus; Orville; Hugo; Eliza`);
  Q('k-scooby', 'screen', 'Name a member of the Scooby-Doo gang (Mystery Inc.)', `
1: Scooby-Doo=Scooby; Shaggy
2: Velma; Fred=Freddie
3: Daphne
4: Scrappy-Doo=Scrappy
no: Mystery Machine>That's their van!`);
  Q('k-pooh', 'books', 'Name a character from Winnie-the-Pooh', `
1: Winnie the Pooh=Pooh=Winnie=Pooh Bear; Piglet; Tigger; Eeyore
2: Christopher Robin; Owl; Rabbit
3: Kanga; Roo
4: Heffalump=Heffalumps; Woozle=Woozles; Lumpy; Gopher; Kessie; Darby; Buster`);
  Q('k-toystory', 'screen', 'Name a character from the Toy Story movies', `
1: Woody; Buzz Lightyear=Buzz; Jessie; Mr. Potato Head=Potato Head
2: Rex; Slinky=Slinky Dog; Hamm; Bo Peep=Bo; Andy; Bullseye; Lotso; Forky
3: Sid; Aliens=Little Green Men=Alien; Zurg=Emperor Zurg; Mrs. Potato Head; Ken; Barbie; Stinky Pete=Prospector; Al=Al McWhiggin; Bonnie; Sarge=Green army men=Army men; Wheezy; Gabby Gabby; Duke Caboom; Andy's mom
4: Mr. Pricklepants; Trixie; Buttercup; Dolly; Chuckles; Big Baby; Stretch; Twitch; Chunk; Sparks; Ducky; Bunny; Giggle McDimples; Combat Carl; Lenny; Etch; Mr. Spell; Rocky Gibraltar; Molly; Hannah; Scud; Babyface; Mr. Shark; RC; Billy Goat Gruff`);
  Q('k-shrek', 'screen', 'Name a character from the Shrek movies', `
1: Shrek; Donkey; Fiona=Princess Fiona; Puss in Boots=Puss
2: Lord Farquaad=Farquaad; Gingerbread Man=Gingy; Dragon; Prince Charming; Fairy Godmother
3: Pinocchio; Three Blind Mice; Big Bad Wolf; Three Little Pigs; Magic Mirror; King Harold; Queen Lillian; Rumpelstiltskin; Doris; Artie=Arthur
4: Dronkeys; Muffin Man; Mongo; Cyclops; Brogan; Cookie; Merlin; Humpty Dumpty; Kitty Softpaws; Jack and Jill`);
  Q('k-lionking', 'screen', 'Name a character from The Lion King', `
1: Simba; Mufasa; Scar; Timon; Pumbaa
2: Nala; Rafiki; Zazu
3: Sarabi; Shenzi; Banzai; Ed; Kiara; Kovu
4: Sarafina; Zira; Nuka; Vitani; Kion; Ono`);
  Q('k-nemo', 'screen', 'Name a character from Finding Nemo or Finding Dory', `
1: Nemo; Dory; Marlin
2: Crush; Bruce; Squirt; Gill
3: Mr. Ray; Darla; Hank; Destiny; Bailey; Coral; Bloat; Peach; Nigel
4: Jacques; Gurgle; Bubbles; Deb; Anchor; Chum; Squishy; Pearl; Tad; Sheldon; Fluke; Rudder; Becky; Gerald; Jenny; Charlie`);
  Q('k-encanto', 'screen', 'Name a member of the Madrigal family in Encanto', `
1: Mirabel; Bruno; Isabela; Luisa
2: Abuela=Abuela Alma=Alma; Dolores; Camilo; Antonio
3: Pepa; Julieta
4: Félix=Felix; Agustín=Agustin; Pedro`);
  Q('k-insideout', 'screen', 'Name an emotion character from Inside Out (1 or 2)', `
1: Joy; Sadness; Anger
2: Fear; Disgust; Anxiety
3: Envy; Embarrassment; Ennui=Boredom
4: Nostalgia
no: Riley>That's the girl, not an emotion!;Bing Bong>That's her imaginary friend!`);
  Q('k-minions', 'screen', 'Name a Minion (or a member of Gru\'s family) from Despicable Me', `
1: Gru; Kevin; Bob; Stuart
2: Agnes; Margo; Edith; Dave; Vector
3: Dr. Nefario=Nefario; Jerry; Carl; Lucy=Lucy Wilde; Phil; Kyle
4: Tim; Mark; Jorge; Otto; Dru; Gru Jr.; Mel; Norbert; Donnie; Lance; Tom; John; Paul; Mike; Larry; Chris`);
  Q('k-bluey', 'screen', 'Name a character from Bluey', `
1: Bluey; Bingo; Bandit; Chilli
2: Muffin; Socks; Stripe; Trixie
3: Nana=Chris=Chris Heeler; Uncle Rad=Rad; Mackenzie; Chloe; Rusty; Indy; Judo; Coco; Snickers; Honey; Calypso
4: Lucky; Pat; Lila; Missy; Winton; Pretzel; Jack; Frisky; Brandy; Wendy; Pom Pom; Unicorse; Mort; Bob`);
  Q('k-strangerthings', 'screen', 'Name a character from Stranger Things', `
1: Eleven=El; Mike; Dustin; Will; Lucas
2: Max; Steve; Hopper; Joyce; Nancy; Jonathan; Vecna
3: Robin; Erica; Billy; Eddie; Murray; Demogorgon; Dr. Brenner=Brenner=Papa; Barb; Mind Flayer
4: Argyle; Bob=Bob Newby; Kali=Eight; Suzie; Karen; Ted; Holly; Chrissy; Jason; Enzo; Yuri; Owens; Mr. Clarke; Keith; Tommy`);
  Q('k-avengers', 'screen', 'Name one of the six heroes in the first Avengers movie (2012)', `
1: Iron Man=Tony Stark; Captain America=Steve Rogers; Thor; Hulk=Bruce Banner
2: Black Widow=Natasha Romanoff=Natasha
3: Hawkeye=Clint Barton
no: Spider-Man=Black Panther=Doctor Strange=Ant-Man=Scarlet Witch=Vision=Falcon=Captain Marvel>Not in the first Avengers movie!;Loki>He's the villain in it!;Nick Fury>He brings them together, but isn't one of the six!`);
  Q('k-guardians', 'screen', 'Name a member of the Guardians of the Galaxy (in the Marvel movies)', `
1: Star-Lord=Peter Quill=Quill; Groot=Baby Groot=I am Groot; Rocket=Rocket Raccoon; Gamora; Drax=Drax the destroyer
2: Mantis; Nebula
3: Yondu; Kraglin
4: Cosmo; Adam Warlock; Phyla=Phyla-Vell; Blurp`);
  Q('k-xmen', 'screen', 'Name a member of the X-Men', `
1: Wolverine=Logan; Professor X=Charles Xavier; Storm; Cyclops; Jean Grey=Marvel Girl=Phoenix=Dark Phoenix
2: Beast; Rogue; Mystique; Magneto; Iceman; Gambit; Nightcrawler; Deadpool; Quicksilver
3: Colossus; Kitty Pryde=Shadowcat; Jubilee; Angel=Archangel; Psylocke; Cable; Emma Frost; Havok; X-23=Laura Kinney
4: Bishop; Polaris; Banshee; Forge; Dazzler; Sunfire; Thunderbird; Longshot; Armor; Pixie; Magik; Northstar; Domino; Sunspot; Cannonball; Wolfsbane; Morph; Darwin`);
  Q('k-batman-villain', 'screen', 'Name a Batman villain', `
1: Joker; Penguin; Riddler; Catwoman; Bane
2: Two-Face=Harvey Dent; Harley Quinn; Poison Ivy; Scarecrow; Mr. Freeze=Mister Freeze
3: Ra's al Ghul; Killer Croc; Mad Hatter; Hush; Clayface; Black Mask; Deathstroke; Carmine Falcone=Falcone; Deadshot; Red Hood
4: Hugo Strange; Victor Zsasz=Zsasz=Mr. Zsasz; Firefly; Man-Bat; Calendar Man; Ventriloquist=Scarface; Killer Moth; Talia al Ghul=Talia; Court of Owls; Professor Pyg; Solomon Grundy; Blockbuster; Anarky; Maxie Zeus; Black Spider; Copperhead; KGBeast; Lady Shiva`);
  Q('k-spider-villain', 'screen', 'Name a Spider-Man villain', `
1: Green Goblin=Norman Osborn=Goblin; Venom; Doctor Octopus=Doc Ock=Otto Octavius
2: Sandman; Vulture; Electro; Mysterio; Lizard; Carnage; Black Cat
3: Kraven=Kraven the Hunter; Rhino; Scorpion; Hobgoblin; Kingpin; Shocker; Morbius; New Goblin=Harry Osborn
4: Chameleon; Jackal; Tombstone; Hammerhead; Mister Negative; Tinkerer; Beetle; Prowler; Boomerang; Morlun; Silvermane; Hydro-Man; Spot; Puma; Swarm; Molten Man`);
  Q('k-starwars-films', 'screen', 'Name a Star Wars movie (any title, with or without its episode number)', `
1: A New Hope=Episode 4=Episode IV=Star Wars=Star Wars 4; The Empire Strikes Back=Empire Strikes Back=Episode V=Episode 5=Star Wars 5; Return of the Jedi=Episode 6=Episode VI=Star Wars 6
2: The Phantom Menace=Phantom Menace=Episode 1=Episode I=Star Wars 1; Revenge of the Sith=Episode 3=Episode III=Star Wars 3=Star Wars Episode 3; The Force Awakens=Episode 7=Episode VII=Star Wars 7; Attack of the Clones=Episode 2=Episode II=Star Wars 2
3: The Last Jedi=Episode 8=Episode VIII=Star Wars 8; The Rise of Skywalker=Episode 9=Episode IX=Star Wars 9; Rogue One; The Mandalorian and Grogu
4: Solo; The Clone Wars
strip: astarwarsstory$; ^starwars; ^episode(i[vx]|v?i{0,3}|[1-9]); ^(the|a(?=newhope))`);
  Q('k-hp-books', 'books', 'Name a Harry Potter book (the 7 main ones)', `
1: Philosopher's Stone=Sorcerer's Stone=Harry Potter and the Philosopher's Stone; Deathly Hallows
2: Chamber of Secrets; Prisoner of Azkaban; Goblet of Fire
3: Order of the Phoenix
4: Half-Blood Prince
no: Cursed Child>A play, not one of the 7 books!;Fantastic Beasts>That's another story!`);
  Q('k-oz', 'books', 'Name a character from The Wizard of Oz', `
1: Dorothy; Scarecrow; Tin Man=Tin Woodman; Cowardly Lion=Lion
2: Toto; Wicked Witch of the West=Wicked Witch=Elphaba; Glinda=Good Witch=The good witch of the north
3: The Wizard=Wizard=Wizard of Oz=Oz; Munchkins=Munchkin; Flying Monkeys=Winged Monkeys
4: Aunt Em=Auntie Em; Uncle Henry; Wicked Witch of the East; Miss Gulch; Professor Marvel; Winkies`);
  Q('k-alice', 'books', 'Name a character from Alice in Wonderland', `
1: Alice; Cheshire Cat=Cat; Mad Hatter=Hatter; White Rabbit=Rabbit
2: Queen of Hearts=Queen; March Hare; Caterpillar=Absolem
3: Dormouse; Tweedledum; Tweedledee; King of Hearts; Mock Turtle; Knave of Hearts
4: Gryphon; Duchess; Bill the Lizard; Dodo; Jabberwock; Humpty Dumpty; Mouse; Cook; White Queen; Red Queen; Dinah; Bandersnatch`);
  Q('k-peterpan', 'books', 'Name a character from Peter Pan', `
1: Peter Pan=Peter; Tinker Bell; Captain Hook=Hook; Wendy=Wendy darling
2: Smee=Mr. Smee; John; Michael; Tick-Tock the Crocodile=Crocodile=Tick Tock
3: Tiger Lily; Lost Boys; Nana; Mermaids=Mermaid
4: Mr. Darling=George Darling; Mrs. Darling; Starkey; Tootles; Nibs; Slightly; Curly; The Twins`);
  Q('k-musketeers', 'books', 'Name a musketeer from The Three Musketeers (or their young friend)', `
1: D'Artagnan=Dartagnan
2: Athos
3: Porthos
4: Aramis
no: Richelieu=Cardinal Richelieu>He is their enemy!;Milady=Milady de Winter>She is their enemy!`);
  Q('k-round-table', 'books', 'Name a knight of King Arthur\'s Round Table', `
1: Lancelot; Galahad
2: Gawain; Percival=Perceval=Parzival
3: Tristan=Tristram; Mordred; Bedivere; Kay
4: Gareth; Bors; Lamorak; Gaheris; Agravain; Lionel; Ector; Palamedes; Dagonet; Pelleas; Yvain=Ywain; Geraint; Safir; Segwarides
no: Merlin>He is the wizard!;Arthur=King Arthur>He's the king!;Guinevere>She's the queen!`);
  Q('k-pokemon-starter', 'games', 'Name a starter Pokémon (the first one you can pick, any generation)', `
1: Bulbasaur; Charmander; Squirtle; Pikachu
2: Chikorita; Cyndaquil; Totodile; Treecko; Torchic; Mudkip
3: Turtwig; Chimchar; Piplup; Snivy; Tepig; Oshawott; Froakie; Fennekin; Chespin; Eevee
4: Rowlet; Litten; Popplio; Grookey; Scorbunny; Sobble; Sprigatito; Fuecoco; Quaxly`);
  Q('k-eevee', 'games', 'Name an Eeveelution (a Pokémon that evolves from Eevee)', `
1: Vaporeon; Jolteon; Flareon
2: Umbreon; Espeon; Sylveon
3: Leafeon
4: Glaceon
no: Eevee>That's the one they evolve from!`);
  Q('k-pokemon-type', 'games', 'Name a Pokémon type', `
1: Fire; Water; Grass; Electric=Lightning=Electricity=Thunder
2: Psychic; Normal; Flying; Ice; Ghost; Dragon
3: Poison; Ground; Rock; Bug; Fighting=Fight; Dark
4: Steel; Fairy
no: Light=Wind=Metal=Earth>Not a Pokémon type!
strip: type$`);
  Q('k-pacman', 'games', 'Name one of the ghosts in Pac-Man', `
1: Blinky
2: Pinky
3: Inky
4: Clyde
no: Pac-Man=Ms. Pac-Man>That's the one they chase!`);
  Q('k-mariokart', 'games', 'Name an item you can get in Mario Kart', `
1: Banana=Banana peel; Red Shell; Blue Shell=Spiny Shell; Mushroom; Green Shell=Shell=Turtle shell
2: Star=Super Star; Lightning=Lightning Bolt; Bullet Bill; Bob-omb=Bomb; Golden Mushroom=Gold Mushroom
3: Blooper=Squid; Coin; Triple Mushroom=Three mushrooms; Triple Red Shells; Triple Green Shells; Triple Bananas; Fire Flower; Boo=Ghost; Super Horn=Horn
4: Fake Item Box=Fake Item; Piranha Plant; Boomerang Flower=Boomerang; Crazy Eight=Crazy 8; Feather; Mega Mushroom; Thunder Cloud; POW Block=POW; Super Leaf=Leaf; Ice Flower; Hammer; Chain Chomp`);
  Q('k-mc-ore', 'games', 'Name an ore or ore block in Minecraft', `
1: Diamond=Diamond ore; Iron; Gold=Gold ore; Coal
2: Emerald; Redstone; Lapis Lazuli=Lapis
3: Copper; Netherite=Ancient Debris; Nether Quartz=Quartz
4: Nether Gold; Deepslate Diamond; Deepslate Iron=Deepslate iron ore; Deepslate Gold; Deepslate Coal; Deepslate Emerald; Deepslate Redstone; Deepslate Lapis Lazuli; Deepslate Copper; Gilded Blackstone
strip: ore$`);
  Q('k-mc-wood', 'games', 'Name a type of wood (tree) in Minecraft', `
1: Oak=Oak wood; Birch; Spruce
2: Jungle=Jungle wood; Acacia; Dark Oak=Dark oak wood
3: Cherry=Cherry blossom=Sakura; Mangrove; Bamboo
4: Crimson; Warped; Pale Oak
strip: wood$`);
  Q('k-amongus', 'games', 'Name a crewmate colour in Among Us', `
1: Red; Blue; Green; Yellow; Black
2: Pink; Orange; White; Purple; Cyan
3: Brown; Lime
4: Maroon; Rose; Banana; Gray=Grey; Tan; Coral`);
  Q('k-sonic', 'games', 'Name a character from the Sonic games', `
1: Sonic=Sonic the Hedgehog; Tails=Miles; Knuckles=Knuckles the echidna; Dr. Eggman=Eggman=Robotnik=Dr. Robotnik=Doctor Eggman
2: Shadow=Shadow the Hedgehog; Amy=Amy Rose; Silver; Rouge
3: Metal Sonic; Blaze; Cream; Big the Cat=Big; Chaos; Infinite; Super Sonic
4: Espio; Vector; Charmy; Omega=E-123 Omega; Jet; Wave; Storm; Mighty; Ray; Cheese; Chao; Marine; Sticks; Zavok; Fang; Bean; Bark; Tikal; Mephiles; Orbot; Cubot; Surge=Surge the Tenrec; Tangle=Tangle the Lemur; Whisper=Whisper the Wolf; Maria=Maria Robotnik; Sage`);
  /* Science, myths, history, everyday lists */
  Q('k-planet', 'science', 'Name a planet in our solar system (or a dwarf planet)', `
1: Mars; Jupiter; Saturn; Earth
2: Venus; Mercury; Neptune; Uranus
3: Pluto
4: Ceres; Eris; Haumea; Makemake
no: Sun=Moon>Not a planet!;Sedna=Quaoar=Gonggong=Orcus>Maybe a dwarf planet one day, but not an official one!`);
  Q('k-moon', 'science', 'Name a moon of a planet in our solar system', `
1: The Moon=Moon=Luna=Our moon; Titan; Europa
2: Io; Ganymede; Callisto; Phobos; Deimos; Enceladus; Triton
3: Charon; Mimas; Rhea; Iapetus; Titania; Oberon; Miranda; Dione; Tethys
4: Ariel; Umbriel; Hyperion; Phoebe; Amalthea; Proteus; Nereid; Pan; Janus; Epimetheus; Pandora; Prometheus; Atlas; Himalia; Thebe; Metis; Adrastea; Puck; Larissa; Galatea; Despina; Thalassa; Naiad; Nix; Hydra; Kerberos; Styx; Elara; Pasiphae; Sinope; Carme; Ananke; Leda; Cordelia; Ophelia; Bianca; Cressida; Desdemona; Juliet; Portia; Rosalind; Belinda; Sycorax; Caliban
no: Pluto>A dwarf planet, not a moon!`);
  Q('k-noble', 'science', 'Name a noble gas', `
1: Helium; Neon
2: Argon
3: Krypton; Xenon
4: Radon; Oganesson
no: Oxygen=Hydrogen=Nitrogen=Chlorine=Fluorine>A gas, but not a noble one!`);
  Q('k-element1', 'science', 'Name a chemical element whose symbol is ONE letter (like O for oxygen)', `
1: Oxygen=O; Hydrogen=H; Carbon=C; Nitrogen=N
2: Sulfur=Sulphur=S; Potassium=K; Uranium=U; Iodine=I; Fluorine=F
3: Phosphorus=P; Boron=B; Vanadium=V
4: Tungsten=W; Yttrium=Y
no: Iron=Fe=Gold=Au=Silver=Ag=Copper=Cu=Lead=Pb=Sodium=Na=Calcium=Ca=Helium=He=Neon=Ne>Its symbol has two letters!`);
  Q('k-element-name', 'science', 'Name a chemical element named after a place or a person', `
1: Americium; Einsteinium; Polonium; Francium
2: Germanium; Curium; Californium; Nobelium; Mendelevium; Europium; Gallium
3: Berkelium; Fermium; Copernicium; Darmstadtium; Hassium; Rutherfordium; Bohrium; Meitnerium; Roentgenium; Scandium; Ruthenium; Lutetium; Hafnium; Magnesium; Manganese; Copper; Strontium; Ytterbium; Yttrium; Erbium; Terbium; Holmium; Thulium
4: Lawrencium; Seaborgium; Dubnium; Nihonium; Moscovium; Tennessine; Livermorium; Flerovium; Oganesson; Samarium; Gadolinium; Rhenium
no: Mercury=Uranium=Neptunium=Plutonium=Cerium=Palladium=Titanium=Helium=Selenium=Tellurium>Named after a planet, god or the sky, not a place or a person!`);
  Q('k-bones', 'science', 'Name a bone in the human body (its real name)', `
1: Skull; Femur=Thigh bone; Rib=Ribs=Rib cage=Ribcage; Spine=Backbone; Jaw=Jawbone
2: Tibia=Shin=Shinbone; Fibula; Humerus=Funny bone; Radius; Ulna; Pelvis=Hip bone=Hip; Kneecap=Patella; Collarbone=Clavicle; Shoulder blade=Scapula; Sternum=Breastbone; Vertebra=Vertebrae; Mandible; Cranium
3: Coccyx=Tailbone; Sacrum; Phalanges=Phalanx=Finger bone; Metacarpals=Metacarpal; Metatarsals=Metatarsal; Carpals; Tarsals; Hyoid; Maxilla; Stapes=Stirrup; Ilium; Ischium; Pubis; Calcaneus=Heel bone=Heel; Talus=Ankle bone; Atlas; Axis
4: Incus=Anvil; Malleus=Hammer; Scaphoid; Lunate; Triquetrum; Pisiform; Trapezium; Trapezoid; Capitate; Hamate; Cuboid; Navicular; Cuneiform; Zygomatic=Cheekbone; Sphenoid; Ethmoid; Vomer; Lacrimal; Nasal; Palatine; Occipital; Parietal; Temporal; Frontal; Sesamoid`);
  Q('k-organ', 'science', 'Name an organ in the human body', `
1: Heart; Brain; Lungs=Lung; Liver; Stomach; Skin
2: Kidney=Kidneys; Intestine=Intestines=Gut=Small intestine=Large intestine=Colon=Bowel; Pancreas; Bladder; Spleen; Eyes=Eye; Ear=Ears; Nose
3: Gallbladder; Appendix; Thyroid; Oesophagus=Esophagus; Tongue; Uterus=Womb; Ovary=Ovaries; Prostate; Larynx; Pharynx; Rectum; Diaphragm
4: Adrenal gland=Adrenal glands; Thymus; Pituitary gland=Pituitary; Pineal gland=Pineal; Hypothalamus; Duodenum; Trachea=Windpipe; Parathyroid; Lymph node=Lymph nodes; Mesentery; Bone marrow; Tonsils=Tonsil`);
  Q('k-greek-letter', 'science', 'Name a letter of the Greek alphabet', `
1: Alpha; Beta; Pi; Omega; Delta
2: Gamma; Sigma; Theta; Lambda; Omicron; Epsilon
3: Zeta; Eta; Kappa; Mu; Phi; Psi; Rho; Tau; Chi
4: Iota; Nu; Xi; Upsilon`);
  Q('k-zodiac', 'mix', 'Name a sign of the zodiac (Western star signs)', `
1: Leo; Scorpio; Aries; Gemini
2: Virgo; Libra; Taurus; Cancer; Pisces; Aquarius
3: Sagittarius; Capricorn
no: Ophiuchus>Some say it should be the 13th, but it's not one of the 12!;Dragon=Tiger=Rat=Dog=Horse=Monkey>That is a Chinese zodiac animal!`);
  Q('k-chinese-zodiac', 'mix', 'Name an animal of the Chinese zodiac', `
1: Dragon; Tiger; Rat=Mouse; Snake
2: Monkey; Horse; Dog; Rabbit=Hare; Pig=Boar
3: Ox=Cow=Buffalo=Bull; Rooster=Chicken; Goat=Sheep=Ram
no: Cat>Only in the Vietnamese zodiac!;Leo=Aries=Scorpio=Lion>That is a Western star sign!`);
  Q('k-rainbow', 'mix', 'Name a colour of the rainbow (the classic seven)', `
1: Red; Blue; Green
2: Yellow; Orange
3: Violet=Purple
4: Indigo
no: Pink=Brown=Black=White=Gold=Cyan=Turquoise>Not one of the seven rainbow colours!`);
  Q('k-chess', 'mix', 'Name a chess piece, or a word from chess (like castling)', `
1: King; Queen; Pawn; Knight=Horse
2: Rook=Castle=Tower; Bishop
3: Castling; Checkmate
4: En passant; Promotion; Fianchetto; Stalemate; Check
no: Jack=Ace=Joker>That is a playing card!`);
  Q('k-poker', 'mix', 'Name a poker hand', `
1: Royal flush; Full house; Pair=One pair; Flush; Straight
2: Two pair=Two pairs; Three of a kind=Trips=Set; Four of a kind=Quads; Straight flush
3: High card
4: Five of a kind
no: Blackjack>That's another card game!`);
  Q('k-cluedo', 'mix', 'Name a suspect or a weapon in Cluedo (Clue)', `
1: Colonel Mustard=Mustard; Miss Scarlett=Scarlett=Miss Scarlet; Professor Plum=Plum; Candlestick; Rope; Knife=Dagger
2: Mrs. Peacock=Peacock; Reverend Green=Mr. Green=Green; Mrs. White=White; Revolver=Gun=Pistol; Lead pipe=Lead piping; Spanner=Wrench
3: Dr. Black=Mr. Boddy=Boddy; Dr. Orchid=Orchid
4: Poison; Horseshoe; Axe; Dumbbell; Trophy; Bat`);
  Q('k-monopoly', 'mix', 'Name a Monopoly token (the playing piece)', `
1: Top hat=Hat; Car=Racing car=Race car=Racecar; Dog=Scottie dog=Scottie; Boat=Battleship=Ship
2: Iron; Boot=Shoe; Thimble; Cat; Wheelbarrow
3: Penguin; Rubber duck=Duck; T-rex=Dinosaur=Tyrannosaurus
4: Horse and rider=Horse; Cannon; Money bag=Sack of money; Howitzer; Purse; Lantern; Rocking horse
no: Dice=Hotel=House>Not a token you move!`);
  Q('k-months31', 'mix', 'Name a month with 31 days', `
1: January; December; July
2: March; May; August
3: October
no: February=April=June=September=November>That month has fewer than 31 days!`);
  Q('k-solfege', 'music', 'Name a note of the "do re mi" scale (solfège)', `
1: Do=Doh; Re=Ray; Mi=Me
2: Fa=Far; So=Sol=Soh
3: La=Lah
4: Ti=Si=Te`);
  Q('k-wonders', 'history', 'Name one of the Seven Wonders of the Ancient World', `
1: Great Pyramid of Giza=Pyramids=Pyramid of Giza=Great Pyramid=Pyramids of egypt
2: Hanging Gardens of Babylon=Hanging Gardens; Colossus of Rhodes=Colossus
3: Lighthouse of Alexandria=Pharos; Statue of Zeus=Statue of Zeus at Olympia
4: Temple of Artemis=Temple of Artemis at Ephesus; Mausoleum at Halicarnassus=Mausoleum
no: Great Wall=Great Wall of China=Colosseum=Taj Mahal=Machu Picchu=Petra=Christ the Redeemer=Chichen Itza>That's one of the NEW seven wonders!;Stonehenge=Sphinx=Parthenon=Eiffel Tower>Not one of the seven!`);
  Q('k-new-wonders', 'history', 'Name one of the New Seven Wonders of the World (chosen in 2007)', `
1: Great Wall of China=Great Wall; Taj Mahal; Colosseum=Coliseum
2: Machu Picchu; Christ the Redeemer=Cristo Redentor=Jesus statue=Christ statue=Statue of Jesus; Petra
3: Chichen Itza=Chichén Itzá
no: Pyramids=Great Pyramid=Pyramids of Giza>It got a special place as the only ancient wonder left, but it's not one of the seven!;Eiffel Tower=Statue of Liberty=Stonehenge=Sydney Opera House=Angkor Wat=Acropolis=Alhambra>It was a finalist, but didn't win!`);
  Q('k-henry8', 'history', 'Name one of the six wives of King Henry VIII', `
1: Anne Boleyn
2: Catherine of Aragon; Jane Seymour
3: Anne of Cleves; Catherine Parr
4: Catherine Howard
no: Elizabeth=Mary=Elizabeth I=Mary I>That was his daughter!`);
  Q('k-us-presidents-face', 'history', 'Name a president carved on Mount Rushmore', `
1: George Washington=Washington; Abraham Lincoln=Lincoln
2: Thomas Jefferson=Jefferson
3: Theodore Roosevelt=Teddy Roosevelt=Roosevelt
no: Franklin Roosevelt=FDR=Franklin D. Roosevelt>The other Roosevelt, Theodore, is on it!;Kennedy=JFK=Obama=Trump>Not on Mount Rushmore!`);
  Q('k-spicegirls', 'music', 'Name a Spice Girl (nickname or real name)', `
1: Posh Spice=Posh=Victoria Beckham=Victoria; Scary Spice=Scary=Mel B=Melanie Brown
2: Baby Spice=Baby=Emma Bunton=Emma; Ginger Spice=Ginger=Geri Halliwell=Geri
3: Sporty Spice=Sporty=Mel C=Melanie Chisholm`);
  Q('k-1d', 'music', 'Name a member of One Direction', `
1: Harry Styles=Harry; Louis Tomlinson=Louis
2: Niall Horan=Niall; Zayn Malik=Zayn
3: Liam Payne=Liam`);
  Q('k-abba', 'music', 'Name a member of ABBA', `
1: Agnetha=Agnetha Fältskog
2: Björn=Björn Ulvaeus; Benny=Benny Andersson
3: Anni-Frid=Frida=Anni-Frid Lyngstad
no: Waterloo=Mamma Mia=Dancing Queen>That's a song!`);
  Q('k-queen', 'music', 'Name a member of the band Queen', `
1: Freddie Mercury=Freddie
2: Brian May
3: Roger Taylor
4: John Deacon
no: Adam Lambert>He sings with them now, but isn't one of the four!`);
  Q('k-reindeer', 'mix', 'Name one of Santa\'s reindeer', `
1: Rudolph=Rudolf; Dasher; Comet
2: Dancer; Prancer; Blitzen; Cupid
3: Vixen; Donner=Donder
no: Olive>That's a joke from the song!;Sven>That's the reindeer in Frozen!`);
  /* Geography with short lists */
  Q('k-continent', 'geo', 'Name a continent or an ocean', `
1: Africa; Europe; Asia; Atlantic=Atlantic Ocean; Pacific=Pacific Ocean
2: North America; South America; Australia=Oceania; Antarctica; Indian Ocean=Indian
3: Arctic Ocean=Arctic; Southern Ocean=Antarctic Ocean
4: Zealandia; Eurasia; Afro-Eurasia; Americas
strip: ocean
no: Mediterranean=Baltic=Caribbean=North Sea=Red Sea>That's a sea, not an ocean!`);
  Q('k-nordic', 'geo', 'Name a Nordic country, or an island land that belongs to one', `
1: Iceland; Norway; Sweden; Denmark
2: Finland
3: Greenland; Faroe Islands=Faroes=Færeyjar
4: Åland=Aland=Åland Islands; Svalbard; Jan Mayen
no: Estonia=Netherlands=Scotland=Germany>Not a Nordic land!;Ireland>Only the name is close to Iceland!`);
  Q('k-uk', 'geo', 'Name a part of the United Kingdom, or one of its island lands nearby', `
1: England; Scotland; Wales
2: Northern Ireland
3: Isle of Man; Jersey; Guernsey
4: Shetland; Orkney; Isle of Wight; Anglesey; Hebrides; Scilly=Isles of Scilly; Sark; Alderney
no: Ireland=Republic of Ireland>That's its own country now!`);
  Q('k-stan', 'geo', 'Name a country that ends in -STAN', `
1: Pakistan; Afghanistan; Kazakhstan
2: Uzbekistan; Kyrgyzstan
3: Tajikistan; Turkmenistan
no: Kurdistan=Dagestan=Tatarstan=Baltistan=Balochistan=Chechnya>That's a region, not a country!`);
  Q('k-guinea', 'geo', 'Name a country with Guinea or Sudan in its name', `
1: Guinea; Sudan
2: Papua New Guinea; South Sudan
3: Equatorial Guinea; Guinea-Bissau
no: Guyana=Ghana>Close, but no!`);
  Q('k-equator', 'geo', 'Name a country the equator goes through', `
1: Brazil; Ecuador; Kenya; Indonesia
2: Colombia; Uganda; Gabon; Somalia
3: DR Congo=Congo DR=Democratic Republic of the Congo=Democratic Republic of Congo=DRC=Congo-Kinshasa=Zaire; Republic of the Congo=Congo=Republic of Congo=Congo-Brazzaville; São Tomé and Príncipe=Sao Tome=São Tomé
4: Kiribati; Maldives
no: Peru=Venezuela=Tanzania=Ethiopia=Nigeria=Malaysia=Singapore>Close, but the equator misses it!`);
  Q('k-danube', 'geo', 'Name a country the Danube river flows through', `
1: Germany; Austria; Hungary
2: Slovakia; Serbia; Romania
3: Bulgaria; Croatia
4: Moldova; Ukraine
no: Czechia=Czech Republic=Switzerland=Poland=Italy=Bosnia>Not on the Danube!;Australia>The Danube is in Europe!`);
  Q('k-nile', 'geo', 'Name a country the Nile river (or its branches) flows through', `
1: Egypt; Sudan
2: Uganda; Ethiopia; South Sudan
3: Kenya; Tanzania; Rwanda; Burundi
4: DR Congo=Democratic Republic of the Congo=Democratic Republic of Congo=DRC=Congo-Kinshasa=Congo; Eritrea
no: Libya=Chad=Somalia>Not on the Nile!;Republic of the Congo=Republic of Congo=Congo-Brazzaville>So close! It is the other Congo.`);
  Q('k-alps', 'geo', 'Name a country that has part of the Alps', `
1: Switzerland; Austria; France; Italy
2: Germany; Slovenia
3: Liechtenstein
4: Monaco
no: Spain=Norway=Andorra=Czechia>Mountains, but not the Alps!;Australia>It has a few Alps of its own, but not these ones!`);
  Q('k-andes', 'geo', 'Name a country the Andes mountains run through', `
1: Peru; Chile; Argentina
2: Bolivia; Colombia; Ecuador
3: Venezuela
no: Brazil=Uruguay=Paraguay=Mexico>No Andes there!`);
  Q('k-yugo', 'geo', 'Name a country that was part of Yugoslavia', `
1: Serbia; Croatia
2: Slovenia; Bosnia and Herzegovina=Bosnia; Montenegro
3: North Macedonia=Macedonia
4: Kosovo
no: Albania=Bulgaria=Romania=Greece=Hungary>A neighbour, but never in Yugoslavia!`);
  Q('k-ussr', 'geo', 'Name a country that was part of the Soviet Union', `
1: Russia; Ukraine
2: Belarus; Kazakhstan; Georgia; Lithuania; Latvia; Estonia
3: Armenia; Azerbaijan; Uzbekistan; Moldova
4: Kyrgyzstan; Tajikistan; Turkmenistan
no: Poland=Czechia=Hungary=East Germany=Bulgaria=Romania=Mongolia=Finland=Afghanistan>Close to the USSR, but never in it!`);
  Q('k-russia-border', 'geo', 'Name a country that borders Russia', `
1: China; Ukraine; Finland; Norway
2: Kazakhstan; Mongolia; Belarus; Estonia; Latvia; Georgia
3: Poland; Lithuania; Azerbaijan; North Korea
no: Japan=United States=USA>Very close across the sea, but no land border!;South Korea>Wrong Korea!`);
  Q('k-china-border', 'geo', 'Name a country that borders China', `
1: India; Russia; Mongolia; North Korea
2: Pakistan; Nepal; Vietnam; Kazakhstan; Afghanistan
3: Bhutan; Myanmar=Burma; Laos; Kyrgyzstan; Tajikistan
no: Japan=South Korea=Thailand=Taiwan=Bangladesh>Close, but no land border with China!`);
  Q('k-seven-summits', 'geo', 'Name the highest mountain of any continent', `
1: Mount Everest=Everest; Kilimanjaro
2: Aconcagua; Denali=Mount McKinley=McKinley; Elbrus=Mount Elbrus
3: Vinson=Mount Vinson=Vinson Massif; Kosciuszko=Mount Kosciuszko; Puncak Jaya=Carstensz Pyramid
no: Mont Blanc>Highest in the Alps, but Elbrus is higher!;K2>Second highest in the world!;Matterhorn=Fuji=Mount Fuji>Not the highest on its continent!`);
  Q('k-great-lakes', 'geo', 'Name one of the Great Lakes of North America', `
1: Lake Superior=Superior; Lake Michigan=Michigan
2: Lake Erie=Erie; Lake Ontario=Ontario
3: Lake Huron=Huron
strip: lake
no: Great Salt Lake=Lake Tahoe=Lake Winnipeg>Not one of the five!`);
  Q('k-nyc', 'geo', 'Name a borough of New York City (or a famous area in it)', `
1: Manhattan; Brooklyn
2: Queens; The Bronx=Bronx; Harlem; Financial District=FiDi; Broadway
3: Staten Island; Times Square; Wall Street; Central Park; SoHo; Chinatown; Fifth Avenue
4: Greenwich Village; Tribeca; Chelsea; Williamsburg; Upper East Side; Upper West Side; Hell's Kitchen; Dumbo; Flushing; Astoria; Coney Island; Midtown; Lower East Side; East Village; Bushwick; Long Island City; Washington Heights; Battery Park; Little Italy; Murray Hill; Gramercy`);
  Q('k-tube', 'geo', 'Name a London Underground (tube) line', `
1: Central; Victoria; Jubilee; Northern
2: Piccadilly; District; Circle; Bakerloo
3: Metropolitan; Elizabeth
4: Hammersmith & City=Hammersmith and City; Waterloo & City=Waterloo and City
strip: line
no: Overground=DLR>That's not a tube line!`);
  Q('k-canada', 'geo', 'Name a Canadian province or territory', `
1: Quebec=Québec; Ontario; British Columbia
2: Alberta; Nova Scotia; Manitoba; Saskatchewan
3: Newfoundland and Labrador=Newfoundland; New Brunswick; Yukon
4: Prince Edward Island=PEI; Nunavut; Northwest Territories
no: Alaska>That's a US state!;Toronto=Vancouver=Montreal=Ottawa>That's a city!`);
  Q('k-australia', 'geo', 'Name an Australian state or territory', `
1: New South Wales; Queensland; Victoria
2: Western Australia; South Australia; Tasmania
3: Northern Territory
4: Australian Capital Territory=ACT; Jervis Bay Territory=Jervis Bay; Norfolk Island; Christmas Island
no: Sydney=Melbourne=Perth=Brisbane=Canberra>That's a city!`);
  Q('k-us-new', 'geo', 'Name a US state that starts with N, M or W', `
1: New York; Michigan; Washington; Nevada
2: New Jersey; Montana; Massachusetts; Minnesota; New Mexico; Missouri; Mississippi; Maine; Wisconsin
3: North Carolina; North Dakota; Nebraska; New Hampshire; Maryland; West Virginia; Wyoming
no: Washington DC=New Orleans=Miami=Milwaukee>That's a city!`);
  Q('k-flag-cross', 'geo', 'Name a country with a cross on its flag', `
1: Switzerland; Denmark; Norway; Sweden; Iceland; Finland; England
2: United Kingdom=UK=Britain=Great Britain; Greece; Georgia; Australia; New Zealand
3: Scotland; Tonga; Dominican Republic; Malta; Jamaica; Burundi; Faroe Islands=Faroes
4: Fiji; Tuvalu; Dominica
no: Japan=Turkey=China=Canada>No cross on that flag!;Ireland>No cross, just green, white and orange stripes!`);
  /* Iceland */
  Q('k-is-euro16', 'iceland', 'Name a player in Iceland\'s squad at Euro 2016', `
1: Gylfi Þór Sigurðsson=Gylfi=Gylfi Sigurðsson; Aron Einar Gunnarsson=Aron Einar=Aron Gunnarsson; Hannes Þór Halldórsson=Hannes=Hannes Halldórsson
2: Kolbeinn Sigþórsson=Kolbeinn; Ragnar Sigurðsson=Raggi Sig; Kári Árnason=Kári; Birkir Bjarnason=Birkir; Jóhann Berg Guðmundsson=Jóhann Berg; Eiður Smári Guðjohnsen=Eiður Smári=Eiður; Jón Daði Böðvarsson=Jón Daði; Alfreð Finnbogason=Alfreð
3: Birkir Már Sævarsson=Birkir Már; Ari Freyr Skúlason=Ari Freyr; Arnór Ingvi Traustason=Arnór Ingvi; Theódór Elmar Bjarnason=Theódór Elmar=Elmar; Emil Hallfreðsson=Emil; Hörður Björgvin Magnússon=Hörður Björgvin
4: Ögmundur Kristinsson=Ögmundur; Ingvar Jónsson=Ingvar; Hjörtur Hermannsson=Hjörtur; Haukur Heiðar Hauksson=Haukur Heiðar; Sverrir Ingi Ingason=Sverrir Ingi; Rúnar Már Sigurjónsson=Rúnar Már
no: Lars Lagerbäck=Lars=Heimir Hallgrímsson=Heimir>He was a coach, not a player!;Albert Guðmundsson=Albert>He came later!`);
  Q('k-is-opp', 'iceland', 'Name a team Iceland\'s men played at Euro 2016 or the 2018 World Cup', `
1: England; France; Argentina; Portugal
2: Croatia; Nigeria; Austria; Hungary
no: Wales=Belgium=Germany=Spain=Netherlands>Iceland didn't play them there!;Australia>Iceland didn't play them there, that one is down under!`);
  Q('k-is-hverfi', 'iceland', 'Name a neighbourhood (hverfi) in Reykjavík', `
1: Vesturbær; Breiðholt; Grafarvogur; Miðbær=Miðborg=Downtown
2: Hlíðar; Laugardalur; Árbær; Grafarholt; Fossvogur; Háaleiti; Kjalarnes; Úlfarsárdalur; Norðlingaholt; Bústaðahverfi; Skerjafjörður
3: Vatnsmýri; Seljahverfi; Hagar; Melar; Þingholt; Skuggahverfi; Norðurmýri; Teigar; Vogar; Heimar; Smáíbúðahverfi; Fell; Bakkar; Hólar; Selás; Ártúnsholt; Bryggjuhverfi; Grandi; Laugarnes; Ártúnshöfði
4: Skjól; Örfirisey; Foldir; Rimar; Borgir; Víkur; Staðir; Engi; Húsahverfi; Hamrahverfi; Höfðar; Gerði; Blesugróf; Kleppur; Hvassaleiti; Múlar; Stekkir
no: Kópavogur=Hafnarfjörður=Garðabær=Seltjarnarnes=Mosfellsbær>That's its own town, not part of Reykjavík!`);
  Q('k-is-capital', 'iceland', 'Name a municipality in Iceland\'s capital area (höfuðborgarsvæðið)', `
1: Reykjavík; Kópavogur; Hafnarfjörður
2: Garðabær; Mosfellsbær
3: Seltjarnarnes
4: Kjósarhreppur=Kjós
no: Álftanes>Part of Garðabær since 2013!;Reykjanesbær=Keflavík=Akranes=Selfoss>Not in the capital area!`);
  Q('k-is-shop', 'iceland', 'Name a supermarket or food shop chain in Iceland', `
1: Bónus; Krónan; Hagkaup
2: Nettó; 10-11=Tíu ellefu; Costco; Kjörbúðin; Iceland
3: Krambúðin; Fjarðarkaup; Extra; Melabúðin; Prís; Heimkaup; Samkaup
4: Nóatún; Kostur; Super 1; Einarsbúð; Víðir; Strax; Úrval; Kaskó
no: IKEA=Elko=Rúmfatalagerinn=Byko=Húsasmiðjan>A shop, but not for food!`);
  Q('k-is-xmas', 'iceland', 'Name something people in Iceland eat or drink at Christmas (jól)', `
1: Hangikjöt; Laufabrauð; Hamborgarhryggur; Malt og appelsín=Jólaöl
2: Rjúpa=Ptarmigan; Möndlugrautur=Ris a la mande=Rice pudding; Piparkökur=Gingerbread; Smákökur=Cookies; Skata; Kalkúnn=Turkey; Konfekt=Mackintosh=Quality Street; Rauðkál=Red cabbage; Grænar baunir=Ora baunir=Green peas
3: Sörur; Uppstúfur=Jafningur=White sauce; Waldorfsalat=Waldorf salad; Purusteik=Pork roast; Lakkrístoppar; Vanilluhringir; Mömmukökur; Brúnaðar kartöflur=Caramel potatoes; Heitt súkkulaði=Hot chocolate; Hnetusteik=Nut roast; Wellington; Hreindýr=Reindeer
4: Gæs=Goose; Önd=Duck; Lambahryggur=Lamb; Rúgbrauð; Spesíur; Hálfmánar; Gyðingakökur; Loftkökur; Kókostoppar; Hafrakökur; Jólagrautur; Kakósúpa
no: Þorramatur=Hákarl=Svið>That's for Þorrablót, not Christmas!`);
  Q('k-is-saga', 'iceland', 'Name an Icelandic saga (Íslendingasaga)', `
1: Njáls saga=Njála; Egils saga=Egla; Laxdæla saga=Laxdæla; Grettis saga=Grettla
2: Gísla saga=Gísla saga Súrssonar; Eiríks saga rauða=Saga of Erik the Red; Grænlendinga saga; Hrafnkels saga=Hrafnkatla; Eyrbyggja saga=Eyrbyggja
3: Gunnlaugs saga ormstungu=Gunnlaugs saga; Fóstbræðra saga; Vatnsdæla saga; Bandamanna saga; Kormáks saga; Hænsa-Þóris saga; Víga-Glúms saga; Bárðar saga Snæfellsáss=Bárðar saga
4: Bjarnar saga Hítdælakappa; Harðar saga; Reykdæla saga; Ljósvetninga saga; Vopnfirðinga saga; Droplaugarsona saga; Fljótsdæla saga; Finnboga saga; Kjalnesinga saga; Svarfdæla saga; Valla-Ljóts saga; Flóamanna saga; Heiðarvíga saga; Hallfreðar saga; Þórðar saga hreðu; Gull-Þóris saga; Króka-Refs saga; Grænlendinga þáttur
strip: saga
no: Heimskringla=Snorra Edda=Edda=Sturlunga saga>Old Icelandic writing, but not one of the sagas of Icelanders!`);
  Q('k-is-island', 'iceland', 'Name an island off Iceland', `
1: Vestmannaeyjar=Westman Islands=Heimaey; Grímsey; Surtsey; Viðey
2: Hrísey; Flatey; Drangey; Engey; Akurey; Papey
3: Elliðaey; Kolbeinsey; Vigur; Málmey; Æðey; Lundey; Bjarnarey; Hellisey; Þerney
4: Brandur; Álsey; Suðurey; Hvalbakur; Hrollaugseyjar; Mánáreyjar; Skrúður; Svefneyjar; Hergilsey; Breiðafjarðareyjar=Islands of Breiðafjörður
no: Greenland=Faroe Islands=Færeyjar>Not part of Iceland!`);
  Q('k-is-pool', 'iceland', 'Name a swimming pool (sundlaug) in Iceland\'s capital area', `
1: Laugardalslaug; Vesturbæjarlaug; Sundhöllin=Sundhöll Reykjavíkur
2: Árbæjarlaug; Breiðholtslaug; Grafarvogslaug; Kópavogslaug; Salalaug; Álftaneslaug; Ásvallalaug; Lágafellslaug
3: Dalslaug; Suðurbæjarlaug; Sundhöll Hafnarfjarðar; Ásgarðslaug; Varmárlaug; Sundlaug Seltjarnarness=Seltjarnarneslaug; Klébergslaug
4: Nauthólsvík
no: Bláa lónið=Blue Lagoon=Sky Lagoon>That's a lagoon, not a pool in town!`);
  Q('k-is-airline', 'iceland', 'Name an Icelandic airline (now or in the past)', `
1: Icelandair; Play=Fly Play; WOW air=WOW
2: Flugfélag Íslands=Air Iceland Connect=Air Iceland; Ernir=Flugfélagið Ernir; Norlandair
3: Loftleiðir; Atlanta=Air Atlanta Icelandic; Iceland Express; Bláfugl=Bluebird Cargo
4: Mýflug; Flugfélag Akureyrar; Arnarflug; Íslandsflug; Landsflug
no: SAS=Norwegian=easyJet=Wizz Air=Atlantic Airways>It flies to Iceland, but it's not Icelandic!`);
  Q('k-is-days', 'iceland', 'Name a day of the week in Icelandic', `
1: Mánudagur; Föstudagur; Laugardagur
2: Sunnudagur; Þriðjudagur; Miðvikudagur
3: Fimmtudagur
no: Monday=Tuesday=Wednesday=Thursday=Friday=Saturday=Sunday>In Icelandic, please!`);
  Q('k-is-pm', 'iceland', 'Name a Prime Minister of Iceland since 1990', `
1: Davíð Oddsson=Davíð; Katrín Jakobsdóttir=Katrín; Bjarni Benediktsson=Bjarni; Kristrún Frostadóttir=Kristrún
2: Sigmundur Davíð Gunnlaugsson=Sigmundur Davíð=Simmi; Jóhanna Sigurðardóttir=Jóhanna; Geir Haarde=Geir H. Haarde=Geir
3: Halldór Ásgrímsson=Halldór; Sigurður Ingi Jóhannsson=Sigurður Ingi
4: Steingrímur Hermannsson=Steingrímur
no: Guðni Th. Jóhannesson=Guðni=Halla Tómasdóttir=Halla=Ólafur Ragnar Grímsson=Vigdís Finnbogadóttir=Vigdís>That's a President, not a Prime Minister!`);
  Q('k-is-film', 'iceland', 'Name an Icelandic film or TV show', `
1: Latibær=LazyTown; Ófærð=Trapped; Næturvaktin; Áramótaskaupið=Skaupið
2: Stella í orlofi; Englar alheimsins=Angels of the Universe; Hrútar=Rams; Dýrið=Lamb; Katla; Verbúðin=Blackport; Fangavaktin; Dagvaktin; Mýrin=Jar City; 101 Reykjavík; Með allt á hreinu
3: Djúpið=The Deep; Börn náttúrunnar=Children of Nature; Kona fer í stríð=Woman at War; Hross í oss=Of Horses and Men; Brot=The Valhalla Murders; Ráðherrann=The Minister; Svanurinn=The Swan; Hamarinn; Pressa; Sódóma Reykjavík; Nýtt líf; Bjarnfreðarson; Heartstone=Hjartasteinn
4: Vonarstræti=Life in a Fishbowl; Volaða land=Godland; Á ferð með mömmu=Driving Mum; Snerting=Touch; Eldfjall=Volcano; Málmhaus=Metalhead; Hvítur hvítur dagur=A White White Day; Undir trénu=Under the Tree; Sumarlandið; Hrafninn flýgur=When the Raven Flies; Útlaginn; Okkar eigin Osló; Stuttur Frakki; Djöflaeyjan=Devil's Island; Foxtrot; Hafið=The Sea; Afinn; Benjamín dúfa`);
  Q('k-is-candy', 'iceland', 'Name an Icelandic sweet or chocolate', `
1: Draumur; Hraun; Þristur; Tópas; Ópal; Prins Póló=Prince Polo
2: Freyju Rís=Rís; Nóa Kropp=Kropp; Djúpur; Sambó; Appolo; Bingókúlur; Pipp; Æðibitar; Síríus=Síríus súkkulaði; Lakkrísreimar
3: Lindubuff=Lindu buff; Tromp; Kúlusúkk; Conga; Nizza; Hraunbitar; Rískubbar; Lakkrísdraumur; Nóa konfekt=Konfekt
no: Mars=Snickers=Twix=KitKat=Kit Kat>Yummy, but not Icelandic!`);
  /* Food */
  Q('k-bigmac', 'food', 'Name something that is in a Big Mac', `
1: Beef=Patty=Patties=Burger=Meat=Beef patty=Hamburger; Cheese=American cheese; Lettuce=Salad; Bun=Bread
2: Big Mac sauce=Special sauce=Sauce=Mac sauce; Pickles=Pickle=Gherkin=Gherkins; Onion=Onions
3: Sesame seeds=Sesame=Sesame seed bun
4: Middle bun=Club layer=Third bun; Salt; Pepper
no: Tomato=Bacon=Ketchup=Egg>Not in a Big Mac!`);
  Q('k-taste', 'food', 'Name one of the five basic tastes', `
1: Sweet=Sweetness; Salty=Salt; Sour
2: Bitter
3: Umami=Savoury=Savory
no: Spicy=Hot>Spicy is pain, not a taste!;Fatty=Kokumi>Some scientists say so, but it isn't one of the five!`);
  Q('k-starbucks', 'food', 'Name a Starbucks cup size', `
1: Tall; Grande
2: Venti
3: Short
4: Trenta; Demi
no: Small=Medium=Large=Big>At Starbucks it has a fancier name!`);
  Q('k-mm', 'food', 'Name a colour of M&M\'s', `
1: Red; Blue; Yellow; Green
2: Brown; Orange
3: Purple
4: Tan; Pink; White
no: Black=Grey=Gray>No M&M's that colour in the bag!`);
  Q('k-english-bfast', 'food', 'Name something on a full English breakfast plate', `
1: Bacon; Eggs=Egg=Fried egg; Sausage=Sausages; Baked beans=Beans
2: Toast=Bread; Mushrooms=Mushroom; Tomato=Tomatoes=Grilled tomato; Black pudding; Hash browns=Hash brown=Potatoes; Orange juice; Coffee; Butter
3: Fried bread; White pudding; Potato cakes; Bubble and squeak
4: Scrambled eggs; Poached egg; Kidneys; Liver; Kippers; Haggis; Soda bread; Oatcake=Oatcakes; Laverbread; Brown sauce=HP sauce; Ketchup; Tea
no: Pancakes=Waffles=Syrup=Croissant>That's not English breakfast!`);
  Q('k-sushi', 'food', 'Name a kind of sushi (or something served with it)', `
1: Maki; Nigiri; Sashimi; California roll; Wasabi; Soy sauce=Soy; Salmon nigiri
2: Temaki=Hand roll; Uramaki=Inside-out roll; Salmon=Sake; Tuna=Maguro; Ginger=Gari=Pickled ginger; Nori=Seaweed; Avocado; Avocado roll; Rice; Cucumber roll; Tuna roll
3: Chirashi; Gunkan=Gunkanmaki; Inari; Futomaki; Hosomaki; Ebi=Shrimp=Prawn; Unagi=Eel; Tamago=Tamagoyaki=Egg; Ikura=Salmon roe; Tobiko; Edamame; Miso soup; Dragon roll; Rainbow roll; Philadelphia roll; Crab
4: Oshizushi=Oshi sushi; Temari; Hamachi=Yellowtail; Uni=Sea urchin; Toro; Saba=Mackerel; Tako=Octopus; Ika=Squid; Hotate=Scallop; Kappa maki=Kappamaki; Tekkamaki; Spicy tuna roll; Masago; Narezushi; Kanpyo; Shiso
no: Ramen=Udon=Tempura=Gyoza>Japanese, but not sushi!`);
  Q('k-steak', 'food', 'Name a cut of steak', `
1: Ribeye=Rib eye; Sirloin; T-bone; Fillet=Filet=Tenderloin=Filet mignon
2: Rump; Porterhouse; Flank; Skirt; Tomahawk; New York strip=Strip=Striploin; Brisket
3: Flat iron; Hanger=Hanger steak; Picanha; Tri-tip; Chuck; Entrecôte=Entrecote; Châteaubriand=Chateaubriand; Denver; Bavette
4: Onglet; Rib cap=Spinalis; Oyster blade; Cowboy steak; Delmonico; Culotte; Teres major; Bistecca alla fiorentina=Fiorentina; Sirloin cap; Point steak
no: Wagyu=Angus=Kobe>That's a kind of cattle, not a cut!`);
  Q('k-coffee', 'food', 'Name a coffee drink you can order in a café', `
1: Latte=Iced latte=Caffe latte=Vanilla latte=Caramel latte=Oat latte; Cappuccino; Espresso; Americano=Iced americano
2: Mocha=Caffè mocha=Iced mocha; Macchiato=Caramel macchiato; Flat white; Iced coffee; Frappuccino=Frappé
3: Cortado; Ristretto; Lungo; Doppio=Double espresso; Affogato; Irish coffee; Cold brew; Café au lait; Filter coffee=Black coffee=Regular coffee=Coffee; Pumpkin spice latte; Decaf=Decaf coffee; Pour over=Pour over coffee; White coffee=Coffee with milk
4: Piccolo; Red eye; Galão; Café bombón; Vienna coffee=Einspänner; Corretto; Breve; Romano; Marocchino; Café de olla; Turkish coffee; Greek frappé; Dalgona; Long black; Cafe Cubano=Cuban coffee
no: Tea=Chai=Hot chocolate=Matcha>No coffee in that!`);
  /* Sport */
  Q('k-euro-win', 'sport', 'Name a country that has won the men\'s European Championship (the Euros)', `
1: Spain; Germany=West Germany; France; Italy; Portugal
2: Netherlands=Holland; Greece; Denmark
3: Soviet Union=USSR; Czechoslovakia
no: England>They reached two finals, but lost both!;Iceland>Quarter-finals in 2016!;Belgium=Croatia=Switzerland>No Euros title yet!`);
  Q('k-ucl', 'sport', 'Name a club that has won the European Cup or the Champions League (up to 2025)', `
1: Real Madrid; Barcelona; Liverpool; Bayern Munich=Bayern; Manchester United=Man United=Man Utd
2: AC Milan=Milan; Chelsea; Manchester City=Man City; Inter Milan=Inter; Juventus; Ajax; PSG=Paris Saint-Germain
3: Porto; Benfica; Borussia Dortmund=Dortmund; Nottingham Forest; Aston Villa; Celtic; Marseille; PSV=PSV Eindhoven
4: Hamburg=Hamburger SV; Steaua Bucharest=Steaua=FCSB; Red Star Belgrade=Red Star=Crvena zvezda; Feyenoord
no: Arsenal=Tottenham=Atletico Madrid=Atlético Madrid=Valencia>They reached a final, but lost!`);
  Q('k-f1champ', 'sport', 'Name a Formula 1 world champion driver (up to 2025)', `
1: Lewis Hamilton=Hamilton; Max Verstappen=Verstappen; Michael Schumacher=Schumacher; Ayrton Senna=Senna
2: Fernando Alonso=Alonso; Sebastian Vettel=Vettel; Kimi Räikkönen=Räikkönen=Raikkonen; Niki Lauda=Lauda; Alain Prost=Prost; Lando Norris=Norris; Nico Rosberg=Rosberg; Jenson Button=Button
3: Mika Häkkinen=Häkkinen=Hakkinen; Nigel Mansell=Mansell; Damon Hill; Jacques Villeneuve=Villeneuve; James Hunt=Hunt; Jackie Stewart=Stewart; Juan Manuel Fangio=Fangio; Nelson Piquet=Piquet; Jim Clark; Emerson Fittipaldi=Fittipaldi
4: Graham Hill; Jack Brabham=Brabham; Alberto Ascari=Ascari; Mario Andretti=Andretti; Jody Scheckter=Scheckter; Alan Jones; Keke Rosberg; Denny Hulme=Hulme; Jochen Rindt=Rindt; John Surtees=Surtees; Phil Hill; Mike Hawthorn=Hawthorn; Giuseppe Farina=Nino Farina=Farina
no: Charles Leclerc=Leclerc=Oscar Piastri=Piastri=George Russell=Russell=Carlos Sainz=Sainz=Daniel Ricciardo=Ricciardo>A great driver, but no title (up to 2025)!;Stirling Moss=Moss>Famous, but never won the title!`);
  Q('k-ballondor', 'sport', 'Name a man who won the Ballon d\'Or from 2000 to 2025', `
1: Lionel Messi=Messi; Cristiano Ronaldo=Ronaldo=CR7
2: Luka Modrić=Modrić=Modric; Karim Benzema=Benzema; Kaká=Kaka; Ronaldinho; Rodri; Ousmane Dembélé=Dembélé=Dembele
3: Fabio Cannavaro=Cannavaro; Andriy Shevchenko=Shevchenko; Pavel Nedvěd=Nedvěd=Nedved; Luís Figo=Figo; Michael Owen=Owen; Ronaldo Nazário=R9
no: Zinedine Zidane=Zidane>He won it in 1998!;Robert Lewandowski=Lewandowski>He was robbed in 2020 (no award that year)!;Thierry Henry=Henry=Neymar=Mbappé=Mbappe=Haaland=Erling Haaland=Vinícius=Vinicius>Close, but never won it!`);
  Q('k-golf', 'sport', 'Name a golf score word (like par)', `
1: Par; Birdie; Hole in one=Ace
2: Eagle; Bogey; Double bogey
3: Albatross=Double eagle; Triple bogey
4: Condor; Quadruple bogey; Ostrich; Snowman
no: Hat-trick=Strike=Spare=Love>That's from another sport!`);
  Q('k-swim', 'sport', 'Name a swimming stroke (or swimming race)', `
1: Freestyle=Front crawl=Crawl; Breaststroke; Backstroke; Butterfly=Fly
2: Medley=Individual medley=IM; Dog paddle=Doggy paddle
3: Sidestroke; Relay
4: Trudgen; Elementary backstroke; Dolphin kick; Open water; Marathon swimming`);
  Q('k-boxing', 'sport', 'Name a weight class in boxing', `
1: Heavyweight; Lightweight; Middleweight
2: Welterweight; Featherweight; Flyweight; Light heavyweight; Cruiserweight
3: Bantamweight; Super middleweight; Super lightweight=Light welterweight; Super featherweight
4: Minimumweight=Strawweight=Mini flyweight; Light flyweight; Super flyweight; Super bantamweight; Light middleweight=Super welterweight; Bridgerweight
no: Paperweight=Bodyweight>Nice try!`);
  Q('k-basket', 'sport', 'Name a position in basketball', `
1: Point guard=PG; Center=Centre
2: Shooting guard=SG; Power forward=PF; Small forward=SF
3: Guard; Forward
4: Sixth man; Stretch four; Combo guard; Swingman; Point forward`);
  Q('k-ringcol', 'sport', 'Name a colour of the Olympic rings', `
1: Red; Blue
2: Yellow; Green
3: Black
no: White>That's the background!;Orange=Purple=Pink>Not one of the five!`);
  /* Music */
  Q('k-metallica', 'music', 'Name a member of Metallica (ever)', `
1: James Hetfield=Hetfield; Lars Ulrich=Lars
2: Kirk Hammett=Kirk; Robert Trujillo=Trujillo; Cliff Burton=Cliff
3: Jason Newsted=Newsted; Dave Mustaine=Mustaine
4: Ron McGovney=McGovney`);
  Q('k-stones', 'music', 'Name a member of the Rolling Stones (ever)', `
1: Mick Jagger=Jagger; Keith Richards=Keith
2: Ronnie Wood=Ron Wood; Charlie Watts=Charlie
3: Bill Wyman; Brian Jones
4: Mick Taylor; Ian Stewart`);
  Q('k-nirvana', 'music', 'Name a member of Nirvana (ever)', `
1: Kurt Cobain=Kurt
2: Dave Grohl=Grohl
3: Krist Novoselic=Novoselic
4: Pat Smear; Chad Channing; Aaron Burckhard; Dale Crover; Jason Everman; Dave Foster
no: Courtney Love>She was Kurt's wife!`);
  Q('k-blackpink', 'music', 'Name a member of BLACKPINK', `
1: Lisa
2: Jennie; Rosé=Rose
3: Jisoo`);
  Q('k-jackson', 'music', 'Name one of Michael Jackson\'s brothers or sisters', `
1: Janet=Janet Jackson; Jermaine
2: La Toya=LaToya; Tito; Jackie
3: Marlon; Randy; Rebbie
no: Michael=Michael Jackson>That's him!;Paris=Prince=Blanket>That's one of his children!`);
  Q('k-orchestra', 'music', 'Name a woodwind or brass instrument', `
1: Flute; Trumpet; Saxophone=Sax=Alto saxophone=Tenor saxophone=Tenor sax=Alto sax; Clarinet; Trombone
2: Oboe; Tuba; French horn=Horn; Bassoon; Recorder; Piccolo
3: Cornet; Euphonium; Flugelhorn; Bagpipes; Harmonica; Panpipes=Pan flute; Sousaphone; Bugle; Cor anglais=English horn
4: Contrabassoon; Bass clarinet; Baritone horn; Ophicleide; Shawm; Didgeridoo; Alphorn; Mellophone; Sackbut; Serpent; Ocarina; Tin whistle; Fife; Bansuri; Shakuhachi; Duduk; Melodica; Crumhorn; Tenor horn
no: Violin=Cello=Viola=Guitar=Harp>That's a string instrument!;Drum=Drums=Xylophone>That's percussion!`);
  /* Kids' shows, books and games */
  Q('k-teletubbies', 'screen', 'Name a Teletubby (or something from their world)', `
1: Tinky Winky; Po; Dipsy; Laa-Laa=Laa Laa=Lala
2: Noo-Noo=Noo Noo; Sun Baby=Baby Sun
3: Tubby Custard; Tubby Toast; Tubbytronic Superdome=Superdome
4: Tiddlytubbies; Voice Trumpets`);
  Q('k-tmnt', 'screen', 'Name a Ninja Turtle, or a friend or enemy of theirs', `
1: Leonardo=Leo; Michelangelo=Mikey; Donatello=Donnie; Raphael=Raph
2: Splinter=Master Splinter; Shredder; April O'Neil=April
3: Casey Jones; Krang; Bebop; Rocksteady; Foot Clan
4: Baxter Stockman; Karai; Leatherhead; Metalhead; Slash; Tokka; Rahzar; Mondo Gecko; Venus de Milo; Hun; Bishop; Mutagen Man; Wingnut; Usagi Yojimbo; Superfly`);
  Q('k-smurfs', 'screen', 'Name a Smurf, or their enemy', `
1: Papa Smurf; Smurfette; Gargamel
2: Brainy Smurf=Brainy; Clumsy Smurf=Clumsy; Hefty Smurf=Hefty; Azrael; Handy Smurf=Handy; Jokey Smurf=Jokey
3: Grouchy Smurf=Grouchy; Lazy Smurf=Lazy; Vanity Smurf=Vanity; Greedy Smurf=Greedy; Baby Smurf=Baby; Grandpa Smurf=Grandpa; Harmony Smurf=Harmony; Poet Smurf=Poet; Painter Smurf=Painter
4: Sassette; Farmer Smurf=Farmer; Chef Smurf=Chef; Tailor Smurf=Tailor; Dreamy Smurf=Dreamy; Nat; Slouchy; Snappy; Scaredy Smurf=Scaredy; Nanny Smurf=Nanny; Smurfwillow; Storm; Lily; Hogatha; Scruple; Johan; Peewit; Baker Smurf=Baker; Miner Smurf=Miner; Wild Smurf=Wild; Sweepy`);
  Q('k-pawpatrol', 'screen', 'Name a pup (or a person) from Paw Patrol', `
1: Chase; Marshall; Skye; Rubble
2: Rocky; Zuma; Ryder; Everest
3: Tracker; Rex; Liberty; Mayor Goodway; Mayor Humdinger=Humdinger; Chickaletta
4: Al; Wildcat; Ella; Tuck; Sweetie; Cap'n Turbot=Captain Turbot; Francois; Katie; Jake; Alex; Farmer Yumi; Farmer Al; Danny; Carlos; Mr. Porter; Robo-Dog`);
  Q('k-peppa', 'screen', 'Name a character from Peppa Pig', `
1: Peppa=Peppa Pig; George=George Pig; Mummy Pig; Daddy Pig
2: Suzy Sheep=Suzy; Rebecca Rabbit=Rebecca; Danny Dog; Pedro Pony; Grandpa Pig; Granny Pig; Madame Gazelle; Zoe Zebra; Candy Cat; Mr. Dinosaur
3: Emily Elephant; Freddy Fox; Richard Rabbit; Miss Rabbit; Mr. Bull; Gerald Giraffe; Mr. Potato; Wendy Wolf; Kylie Kangaroo; Belinda Bear; Chloé Pig=Chloe; Grampy Rabbit; Mr. Zebra; Teddy; Baby Evie=Evie
4: Molly Mole; Delphine Donkey; Didier Donkey; Mandy Mouse; Pandora Panda; Peggi and Pando=Peggi=Pando; Edmond Elephant; Alexander Pig; Uncle Pig; Auntie Pig; Mr. Fox; Doctor Brown Bear; Mr. Rabbit; Grandad Dog; Captain Dog; Mr. Wolf; Polly Parrot
strip: pig$`);
  Q('k-dahl', 'books', 'Name a book by Roald Dahl', `
1: Charlie and the Chocolate Factory=Willy Wonka=Charlie and chocolate factory=Willy wonka and the chocolate factory; Matilda; The BFG=BFG; The Witches=Witches
2: James and the Giant Peach; Fantastic Mr Fox=Fantastic Mr. Fox=Mr fox; The Twits=Twits; George's Marvellous Medicine
3: Danny the Champion of the World; Esio Trot; The Enormous Crocodile; Charlie and the Great Glass Elevator; Boy; Going Solo
4: The Giraffe and the Pelly and Me; The Magic Finger; The Minpins=Billy and the Minpins; Revolting Rhymes; Dirty Beasts; The Vicar of Nibbleswicke; Tales of the Unexpected; Kiss Kiss; Someone Like You; The Gremlins; My Uncle Oswald; Rhyme Stew; The Mildenhall Treasure
no: Harry Potter=Diary of a Wimpy Kid=The Gruffalo=Gruffalo>Not by Roald Dahl!`);
  Q('k-wonka-kids', 'books', 'Name one of the five children who win a golden ticket in Charlie and the Chocolate Factory', `
1: Charlie=Charlie Bucket
2: Augustus Gloop=Augustus; Veruca Salt=Veruca
3: Violet Beauregarde=Violet; Mike Teavee=Mike TV=Mike
no: Willy Wonka=Wonka=Grandpa Joe>He's in the story, but not one of the five kids!`);
  Q('k-narnia', 'books', 'Name a Narnia book or one of the four Pevensie children', `
1: The Lion, the Witch and the Wardrobe=Lion Witch and Wardrobe; Lucy; Edmund
2: Prince Caspian; The Voyage of the Dawn Treader=Dawn Treader; Peter; Susan
3: The Silver Chair; The Magician's Nephew; The Horse and His Boy
4: The Last Battle
no: Aslan>He's the lion!;Mr. Tumnus=Tumnus=White Witch=Jadis>In the books, but not a Pevensie!`);
  Q('k-seuss', 'books', 'Name a book by Dr. Seuss', `
1: The Cat in the Hat=Cat in the Hat; How the Grinch Stole Christmas=The Grinch=Grinch; Green Eggs and Ham
2: The Lorax=Lorax; Horton Hears a Who=Horton; Oh, the Places You'll Go=Oh the Places You'll Go; One Fish Two Fish Red Fish Blue Fish=One Fish Two Fish
3: Fox in Socks; Hop on Pop; The Sneetches; Yertle the Turtle; Horton Hatches the Egg; The Cat in the Hat Comes Back; There's a Wocket in My Pocket=Wocket in my pocket; Dr. Seuss's ABC
4: The Butter Battle Book; Bartholomew and the Oobleck; If I Ran the Zoo; If I Ran the Circus; McElligot's Pool; The 500 Hats of Bartholomew Cubbins; And to Think That I Saw It on Mulberry Street=Mulberry Street; Oh, the Thinks You Can Think; Mr. Brown Can Moo; I Can Read with My Eyes Shut; Ten Apples Up on Top; Great Day for Up; Happy Birthday to You; Thidwick the Big-Hearted Moose; The King's Stilts; Gertrude McFuzz; Did I Ever Tell You How Lucky You Are`);
  Q('k-zelda', 'games', 'Name a Legend of Zelda game', `
1: Breath of the Wild; Tears of the Kingdom; Ocarina of Time
2: Majora's Mask; Twilight Princess; The Wind Waker=Wind Waker; Skyward Sword; A Link to the Past; Link's Awakening
3: Minish Cap; Spirit Tracks; Phantom Hourglass; A Link Between Worlds; Echoes of Wisdom; Oracle of Ages; Oracle of Seasons; Four Swords; Zelda II=The Adventure of Link=Adventure of Link; Hyrule Warriors; Age of Calamity
4: Tri Force Heroes; Four Swords Adventures; Cadence of Hyrule; Link's Crossbow Training; BS Zelda; Zelda's Adventure; The Faces of Evil; The Wand of Gamelon; Ancient Stone Tablets
strip: ^legendofzelda
no: Zelda>That's the princess! Name a game!;Link>That's the hero! Name a game!`);
  Q('k-gta', 'games', 'Name a Grand Theft Auto game', `
1: GTA V=GTA 5=Grand Theft Auto V=GTA Five; San Andreas=GTA San Andreas; Vice City=GTA Vice City
2: GTA IV=GTA 4; GTA III=GTA 3; GTA VI=GTA 6; GTA Online
3: Liberty City Stories; Vice City Stories; Chinatown Wars; GTA 2=GTA II
4: GTA London 1969=London 1969; GTA London 1961=London 1961; GTA Advance; The Lost and Damned; The Ballad of Gay Tony; Grand Theft Auto=GTA 1
no: Red Dead Redemption=Red Dead=Bully=Max Payne>Also by Rockstar, but not GTA!`);
  Q('k-infinity', 'screen', 'Name one of the six Infinity Stones (Marvel)', `
1: Time Stone=Time; Power Stone=Power
2: Mind Stone=Mind; Space Stone=Space=Tesseract
3: Reality Stone=Reality=Aether
4: Soul Stone=Soul
strip: stone
no: Infinity Gauntlet=Gauntlet>That's the glove they go in!`);
  Q('k-kardashian', 'screen', 'Name a Kardashian or Jenner sister or brother', `
1: Kim=Kim Kardashian; Kylie=Kylie Jenner; Kendall=Kendall Jenner
2: Khloé=Khloe=Khloé Kardashian; Kourtney=Kourtney Kardashian
3: Rob=Rob Kardashian
4: Brody Jenner=Brody; Brandon Jenner=Brandon; Burt Jenner=Burt; Casey Jenner=Casey
no: Kris Jenner=Kris=Caitlyn Jenner=Caitlyn=Bruce Jenner=Robert Kardashian>That's a parent!;Kanye=Kanye West=North=North West>Family, but not a sister or brother!`);
  /* History, myths */
  Q('k-roman-emp', 'history', 'Name a Roman emperor', `
1: Augustus; Nero; Caligula; Constantine=Constantine the Great; Marcus Aurelius
2: Tiberius; Claudius; Hadrian; Trajan; Commodus; Vespasian; Diocletian
3: Titus; Domitian; Caracalla; Septimius Severus; Antoninus Pius; Galba; Otho; Vitellius; Nerva; Elagabalus; Justinian; Theodosius; Julian=Julian the Apostate; Romulus Augustulus; Aurelian
4: Lucius Verus; Pertinax; Didius Julianus; Geta; Macrinus; Severus Alexander; Maximinus Thrax; Gordian; Philip the Arab; Decius; Valerian; Gallienus; Claudius Gothicus; Probus; Carus; Constantius; Galerius; Maxentius; Licinius; Jovian; Valentinian; Valens; Gratian; Honorius; Arcadius; Majorian; Anthemius; Trebonianus Gallus; Aemilian; Tacitus; Florian; Carinus; Numerian; Maximian; Severus; Constans; Magnentius; Petronius Maximus; Avitus; Libius Severus; Olybrius; Glycerius; Julius Nepos
no: Julius Caesar=Caesar>He ruled Rome, but was never emperor!;Spartacus>He fought against Rome!`);
  Q('k-olympians', 'history', 'Name one of the twelve Olympian gods (Greek names)', `
1: Zeus; Poseidon; Athena; Apollo; Aphrodite
2: Hera; Ares; Hermes; Artemis
3: Hephaestus; Demeter; Dionysus
4: Hestia; Hades
no: Jupiter=Mars=Venus=Neptune=Mercury=Minerva=Juno=Diana=Vulcan=Pluto=Bacchus=Ceres=Vesta>That's the Roman name! Give the Greek one!;Hercules=Heracles=Perseus=Achilles>A hero, not an Olympian god!;Kronos=Cronus=Gaia=Uranus>That's an older god, a Titan or before!`);
  Q('k-norse', 'history', 'Name a Norse god or goddess', `
1: Odin=Óðinn=Oðinn; Thor=Þór; Loki
2: Freyja=Freya; Frigg; Baldur=Balder=Baldr; Heimdall=Heimdallur; Tyr=Týr; Freyr=Frey; Hel=Hela
3: Njord=Njörður=Njörd; Bragi; Idun=Iðunn=Idunn; Vidar=Víðar; Vali=Váli; Skadi=Skaði; Sif; Hod=Höður=Hodr; Ull=Ullur=Ullr; Forseti; Mimir=Mímir
4: Hermod=Hermóður; Kvasir; Gefjon; Eir; Saga=Sága; Nanna; Sigyn; Jord=Jörð; Rán; Ægir; Sol=Sól; Mani=Máni; Hœnir=Hænir; Lofn; Sjöfn; Vör; Syn; Snotra; Fulla; Gná; Hlín; Gerd=Gerður
no: Fenrir=Jörmungandur=Jormungandr=Sleipnir>That's a beast, not a god!;Ymir=Surtur=Surt>That's a giant!;Valhalla=Asgard=Ásgarður>That's a place!`);
  Q('k-egypt-gods', 'history', 'Name an ancient Egyptian god or goddess', `
1: Ra=Re; Anubis; Osiris; Isis; Horus
2: Set=Seth; Thoth; Bastet=Bast; Sobek; Hathor; Amun=Amon=Amun-Ra
3: Ptah; Sekhmet; Nut; Geb; Shu; Tefnut; Nephthys; Maat=Ma'at; Aten; Khonsu; Khepri; Atum; Bes; Taweret; Apophis=Apep
4: Khnum; Montu; Neith; Hapi; Wadjet; Nekhbet; Min; Serqet=Selket; Mut; Anuket; Satet; Meretseger; Heqet; Renenutet; Sopdet; Wepwawet; Hu; Sia; Heka; Seshat; Babi; Menhit; Mafdet; Aker
no: Cleopatra=Tutankhamun=Ramses=Ramesses>That's a pharaoh, not a god!;Sphinx>A statue, not a god!`);
  Q('k-pharaoh', 'history', 'Name a pharaoh (or ruler) of ancient Egypt', `
1: Tutankhamun=Tutankhamen=King Tut=Tut; Cleopatra; Ramesses II=Ramses II=Ramesses=Ramses=Ramses the Great
2: Khufu=Cheops; Hatshepsut; Akhenaten=Akhenaton; Nefertiti
3: Khafre=Chephren; Menkaure=Mycerinus; Djoser=Zoser; Thutmose III=Thutmose; Seti I=Seti; Amenhotep III=Amenhotep; Narmer=Menes; Sneferu=Snefru; Ptolemy
4: Ramesses III=Ramses III; Psamtik; Taharqa; Necho; Merneptah; Horemheb; Ay; Smenkhkare; Ahmose; Mentuhotep; Senusret; Amenemhat; Pepi II=Pepi; Unas; Sobekneferu; Thutmose I; Thutmose II; Amenhotep IV; Hor-Aha; Den; Userkaf; Sahure; Nectanebo; Alexander the Great; Caesarion
no: Moses>He's in the Bible story, but he wasn't pharaoh!;Anubis=Ra=Osiris>That's a god, not a pharaoh!`);
  /* Science and nature */
  Q('k-cloud', 'nature', 'Name a type of cloud', `
1: Cumulus; Cirrus; Stratus; Cumulonimbus
2: Nimbus; Nimbostratus; Altocumulus; Stratocumulus; Cirrostratus; Cirrocumulus; Altostratus
3: Lenticular; Mammatus; Noctilucent; Contrail; Fog; Thundercloud=Storm cloud
4: Shelf cloud=Arcus; Asperitas; Pileus; Kelvin-Helmholtz; Fluctus; Wall cloud; Roll cloud; Funnel cloud; Nacreous=Polar stratospheric; Pyrocumulus; Virga; Undulatus; Castellanus; Incus; Velum; Mamma; Morning Glory`);
  Q('k-moonphase', 'science', 'Name a phase of the Moon', `
1: Full moon; New moon; Half moon
2: Crescent=Waxing crescent=Waning crescent; Gibbous=Waxing gibbous=Waning gibbous
3: First quarter=Quarter moon; Last quarter=Third quarter
4: Blue moon; Supermoon; Blood moon; Harvest moon; Dark moon
strip: moon`);
  Q('k-panthera', 'nature', 'Name one of the big cats in the genus Panthera (the roaring cats)', `
1: Lion; Tiger
2: Leopard; Jaguar
3: Snow leopard
no: Cheetah=Puma=Cougar=Lynx=Ocelot=Clouded leopard>A wild cat, but not a Panthera!;Panther>Panther isn't its own kind, it's a black leopard or jaguar!`);
  Q('k-dino-period', 'science', 'Name a period of Earth\'s history (like the Jurassic)', `
1: Jurassic; Cretaceous; Triassic; Ice Age
2: Cambrian; Permian; Carboniferous; Devonian; Stone Age; Bronze Age; Iron Age
3: Ordovician; Silurian; Quaternary; Paleogene; Neogene; Holocene; Pleistocene; Precambrian; Mesozoic; Paleozoic; Cenozoic
4: Ediacaran; Cryogenian; Tonian; Eocene; Oligocene; Miocene; Pliocene; Paleocene; Hadean; Archean; Proterozoic; Anthropocene; Tertiary; Phanerozoic`);
  Q('k-polygon', 'science', 'Name a flat shape with straight sides (a polygon)', `
1: Triangle=Right triangle=Equilateral triangle=Isosceles triangle; Square; Rectangle=Oblong; Pentagon; Hexagon
2: Octagon; Rhombus=Diamond; Parallelogram; Trapezium=Trapezoid; Heptagon
3: Decagon; Nonagon=Enneagon; Kite; Dodecagon; Quadrilateral; Star
4: Hendecagon=Undecagon; Tridecagon; Icosagon; Chiliagon; Myriagon; Megagon; Googolgon; Pentagram; Hexagram; Tetradecagon
no: Circle=Oval=Ellipse>That's round, no straight sides!;Cube=Pyramid=Sphere>That's 3D!`);
  Q('k-time-unit', 'science', 'Name a unit of time', `
1: Second; Minute; Hour; Day; Year
2: Week; Month; Decade; Century; Millisecond
3: Millennium; Fortnight; Microsecond; Nanosecond; Season
4: Picosecond; Femtosecond; Attosecond; Zeptosecond; Jiffy; Aeon=Eon; Era; Epoch; Planck time; Lustrum; Olympiad; Sol; Shake; Leap year; Quarter; Semester; Sidereal day; Score
no: Light year=Lightyear>That's a distance, not a time!`);

  /* ---------------- Everyday questions ----------------
     Wide questions anyone can answer ("Name a farm animal"), so most of every game and every Daily Dive needs no fan
     knowledge. The lists are long on purpose: with a wide question, a right answer that is missing from the list
     feels unfair. The first answers people think of are tier 1, and the long tail is tier 4. The more of these there
     are, the longer it takes before a game shows the same one again (about 185 count now, with the EASY ones below).
     Where a typed answer in Icelandic is easy to add ("Lax" for salmon), it is an extra name after "=".
     An answer many people will try that is not right gets a "no:" note that says why ("Salt" is a mineral, not a
     spice). Children play here: no swear words, dating apps or other grown-up things on the lists. */
  Q('e-browser', 'brands', 'Name a web browser', `
1: Chrome=Google Chrome; Safari; Firefox=Mozilla Firefox=Mozilla
2: Edge=Microsoft Edge; Internet Explorer=IE=Explorer; Opera
3: Brave; Tor=Tor Browser; DuckDuckGo; Vivaldi; Samsung Internet; Netscape=Netscape Navigator; Arc; Opera GX; Opera Mini
4: Chromium; Lynx; Mosaic; Konqueror; Pale Moon; Waterfox; LibreWolf; SeaMonkey; Maxthon; Yandex Browser=Yandex; UC Browser; Midori; Epiphany=GNOME Web; Camino; Flock; Dolphin; Puffin; Falkon; Zen=Zen Browser; Orion; Silk=Amazon Silk; K-Meleon; Dillo; NetSurf; Links; w3m; WorldWideWeb=Nexus; Avant; Lunascape; SRWare Iron=Iron; Ladybird; qutebrowser; Basilisk; Firefox Focus; Kiwi; Whale=Naver Whale; Coc Coc; Slimjet; Comodo Dragon; Galeon; OmniWeb; iCab
no: Google=Bing=Yahoo>That's a search engine, not a browser!
no: web browser=browser=internet=the internet>Which one? Give it a name!`);
  Q('e-farm', 'animals', 'Name a farm animal', `
1: Cow=Cattle=Bull=Calf=Baby cow; Pig=Hog=Piglet=Sow; Chicken=Hen=Rooster=Chick=Cockerel; Horse=Mare=Stallion=Foal; Sheep=Lamb=Ram=Ewe
2: Goat; Duck=Duckling; Donkey; Turkey; Goose=Geese=Gosling; Rabbit=Bunny
3: Llama; Alpaca; Ox=Oxen; Mule; Pony; Bee=Honeybee; Dog=Sheepdog; Cat=Barn cat
4: Guinea fowl; Quail; Yak; Water buffalo=Buffalo; Emu; Ostrich; Reindeer; Camel=Dromedary; Peacock=Peafowl; Pigeon; Bison; Zebu; Deer; Mink; Pheasant; Silkworm; Guinea pig; Rhea; Trout; Salmon; Carp; Tilapia; Snail; Hinny; Elk; Partridge
no: Lion=Tiger=Elephant=Giraffe=Monkey=Zebra>That one lives in the zoo, not on the farm!;Wolf>The farmer hopes not!;Farmer=Tractor>Ha! An animal, please.`);
  Q('e-pizza', 'food', 'Name a pizza topping', `
1: Cheese=Mozzarella=Extra cheese; Pepperoni; Mushroom; Ham; Pineapple
2: Onion=Red onion; Olive=Black olive; Pepper=Bell pepper=Paprika=Green peppers; Sausage; Bacon; Tomato=Tomato sauce=Marinara; Chicken=BBQ chicken; Salami
3: Basil; Anchovy; Spinach; Sweetcorn=Corn; Jalapeño=Jalapeno; Garlic; Tuna; Minced beef=Beef=Ground beef; Rocket=Arugula; Parmesan; Chilli=Chili=Chilli flakes; Oregano; Prosciutto=Parma ham; Pesto; Artichoke; Egg; Dates
4: Capers; Feta; Goat cheese=Goat's cheese; Gorgonzola=Blue cheese; Ricotta; Burrata; Chorizo; 'Nduja=Nduja; Pancetta; Meatball; Kebab=Doner; Prawn=Shrimp; Clam; Mussel; Squid; Salmon; Aubergine=Eggplant; Courgette=Zucchini; Potato; Broccoli; Pear; Fig; Banana; Truffle; Honey=Hot honey; Sun-dried tomato; Cherry tomato; Pulled pork; Duck; Lamb; Bresaola; Speck; Mortadella; Guanciale; Cream cheese; Cheddar; Provolone; Pecorino; Pine nut; Walnut; Peanut; Leek; Asparagus; Pumpkin; Sweet potato; Avocado; Pickle=Gherkin; Nacho; French fries=Fries=Chips; Barbecue sauce=BBQ sauce
no: Dough=Crust=Base>That's the pizza itself, not a topping!`);
  Q('e-spice', 'food', 'Name a herb or a spice', `
1: Pepper=Black pepper; Cinnamon; Basil; Garlic
2: Oregano; Parsley; Ginger; Mint; Paprika=Smoked paprika; Chilli=Chili=Chili powder=Red pepper; Rosemary; Thyme; Vanilla; Curry=Curry powder; Fennel=Fennel seeds
3: Cumin; Turmeric; Nutmeg; Coriander=Cilantro; Dill; Saffron; Clove; Sage; Bay leaf=Bay; Cardamom; Chives; Cayenne=Cayenne pepper; Mustard=Mustard seed; Tarragon; Lemongrass
4: Star anise; Anise=Aniseed; Allspice; Caraway; Marjoram; Sumac; Fenugreek; Juniper=Juniper berry; Mace; Lovage; Chervil; Savory; Lavender; Wasabi; Horseradish; Galangal; Nigella=Black cumin; Asafoetida=Hing; Za'atar=Zaatar; Garam masala; Five spice; Szechuan pepper=Sichuan pepper; White pepper; Pink peppercorn; Long pepper; Grains of paradise; Annatto; Tamarind; Liquorice=Licorice; Poppy seed; Sesame=Sesame seed; Celery seed; Curry leaf; Makrut lime leaf=Lime leaf=Kaffir lime leaf; Borage; Hyssop; Sorrel; Lemon balm; Angelica; Epazote; Shiso=Perilla; Ajwain=Carom; Mahlab; Tonka bean; Onion powder; Garlic powder; Chipotle; Harissa; Ras el hanout; Herbes de Provence; Peppermint; Spearmint; Arctic thyme=Blóðberg=Blodberg
no: Sugar>Sweet, but not a spice!;Ketchup=Mayonnaise>That's a sauce!;Salt=Sea salt>A mineral! Herbs and spices come from plants.`);
  Q('e-pasta', 'food', 'Name a kind of pasta', `
1: Spaghetti; Macaroni=Elbow macaroni=Elbows=Elbow=Mac and cheese; Lasagne=Lasagna; Penne
2: Ravioli; Fusilli=Spirals; Tagliatelle; Tortellini; Linguine; Fettuccine; Noodles=Noodle
3: Farfalle=Bow tie=Bowtie=Bows=Butterfly; Rigatoni; Gnocchi; Cannelloni; Orzo; Conchiglie=Shells=Shell pasta; Pappardelle; Vermicelli; Capellini=Angel hair; Ziti; Rotini
4: Orecchiette; Bucatini; Cavatappi; Tortelloni; Ditalini; Paccheri; Casarecce; Gemelli; Radiatori; Rotelle=Wagon wheels; Campanelle; Strozzapreti; Trofie; Mafalde=Mafaldine; Bigoli; Pici; Tagliolini; Tonnarelli; Manicotti; Agnolotti; Cappelletti; Anelli=Anelletti; Stelline; Fregola; Cavatelli; Malloreddus; Garganelli; Mezzelune; Fagottini; Sagnarelli; Trenette; Calamarata; Lumache; Tortiglioni; Mostaccioli; Pastina; Acini di pepe; Spaghettini; Spaghettoni; Spätzle=Spaetzle=Spatzle; Lanterne; Scialatielli; Busiate; Candele; Creste di gallo; Fileja; Foglie d'ulivo; Girandole; Gigli; Sedanini
no: Pizza>Italian, but not pasta!;Rice=Risotto>That's rice!;Bolognese=Carbonara=Pesto>That's a sauce, not a pasta!
strip: pasta$`);
  Q('e-berry', 'food', 'Name a berry', `
1: Strawberry; Blueberry; Raspberry; Blackberry
2: Cranberry; Gooseberry; Blackcurrant; Redcurrant; Grape; Bilberry
3: Elderberry=Elder; Mulberry; Lingonberry; Cloudberry; Goji=Goji berry=Wolfberry; Açaí=Acai; Juniper=Juniper berry; Boysenberry; Loganberry; Crowberry; Rowan=Rowanberry; Huckleberry
4: Sea buckthorn; Salmonberry; Dewberry; Tayberry; Bearberry; Barberry; Chokeberry=Aronia; Serviceberry=Saskatoon=Juneberry; Honeyberry=Haskap; Wineberry; Thimbleberry; Marionberry; Olallieberry; Youngberry; Whitecurrant; Jostaberry; Holly=Holly berry; Mistletoe; Hawthorn=Haw; Sloe; Bunchberry; Partridgeberry; Buffaloberry; Nannyberry; Hackberry; Chokecherry; Physalis=Cape gooseberry=Goldenberry; Maqui; Miracle berry; Bog bilberry; Stone bramble; Arctic raspberry=Arctic bramble; Banana; Tomato; Watermelon; Kiwi; Pumpkin; Avocado; Aubergine=Eggplant; Pomegranate
no: Halle Berry=Chuck Berry>Ha! A fruit, please.;Cherry=Plum=Peach=Apricot>A stone fruit, not a berry!;Apple=Pear>A fruit, but not a berry!`);
  Q('e-cheese', 'food', 'Name a kind of cheese', `
1: Cheddar=Cheddar cheese; Mozzarella; Parmesan=Parmigiano=Parmigiano Reggiano; Brie; Feta
2: Gouda; Camembert; Blue cheese; Cream cheese=Philadelphia; Goat cheese=Goat's cheese=Chèvre=Chevre; Swiss cheese=Swiss; Halloumi; Cottage cheese; Edam
3: Gorgonzola; Emmental=Emmentaler; Gruyère=Gruyere; Ricotta; Mascarpone; Stilton; Roquefort; Manchego; Havarti; Pecorino=Pecorino Romano; Provolone; Paneer; Burrata; Monterey Jack=Pepper Jack=Jack; Red Leicester; American cheese=American
4: Jarlsberg; Raclette; Comté=Comte; Taleggio; Fontina; Asiago; Grana Padano; Port Salut; Limburger; Maasdam; Tilsit=Tilsiter; Wensleydale; Double Gloucester; Cheshire; Caerphilly; Lancashire; Cotija; Queso fresco; Oaxaca; Colby; Muenster=Munster; Reblochon; Époisses=Epoisses; Morbier; Mimolette; Appenzeller; Tête de Moine=Tete de Moine; Brunost=Geitost; Gamalost; Danablu=Danish blue; Esrom; Västerbotten=Vasterbotten; Leerdammer; Leyden; Boursin; Neufchâtel=Neufchatel; Scamorza; Caciocavallo; Stracciatella; Stracchino; Quark; Kefalotyri; Graviera; Kashkaval; Bryndza; Oscypek; Cabrales; Idiazabal; Mahón=Mahon; Tetilla; Labneh; Akkawi; Nabulsi; Chhena; Skyr; Óðalsostur=Odalsostur; Gull ostur=Gullostur; Höfðingi=Hofdingi; Dala brie; Tindur; Búri=Buri; Mysingur; Mysuostur; String cheese=Cheese strings; Babybel; Cantal; Saint-Nectaire; Pont-l'Évêque=Pont l'Eveque; Livarot; Brillat-Savarin; Cambozola; Dolcelatte; Shropshire Blue; Cornish Yarg; Stinking Bishop; Ossau-Iraty; Beaufort; Vacherin; Sbrinz; Kasseri; Mizithra; Anthotyro; Manouri; Telemea; Sirene; Tvorog; Twaróg=Twarog; Paški sir=Pag cheese; Casu marzu; Robiola; Bel Paese; Montasio; Piave; Provola; Ragusano; Bitto; Castelmagno; Crescenza
no: Butter=Milk=Yoghurt=Yogurt>Made from milk, but not cheese!
strip: cheese$`);
  Q('e-citrus', 'food', 'Name a citrus fruit', `
1: Orange; Lemon; Lime
2: Grapefruit; Mandarin; Clementine; Tangerine
3: Satsuma=Mikan; Pomelo; Blood orange; Kumquat; Yuzu; Bergamot
4: Citron; Tangelo; Ugli fruit=Ugli; Calamansi=Calamondin; Key lime; Makrut lime=Kaffir lime; Finger lime; Buddha's hand; Bitter orange=Seville orange; Navel orange; Sudachi; Kabosu; Minneola; Meyer lemon; Dekopon=Sumo; Oroblanco=Sweetie; Rangpur; Etrog; Kinnow; Ponkan; Tangor; Hyuganatsu; Shikuwasa; Amanatsu; Iyokan; Jaffa orange; Valencia orange; Cara cara; Limequat; Orangelo; Citrange; Chinotto; Limetta=Sweet lime; Desert lime; Pompia; Lumia; Ortanique; Mandelo
no: Pineapple=Kiwi=Mango>Sour maybe, but not a citrus!`);
  Q('e-bread', 'food', 'Name a kind of bread', `
1: White bread=White; Baguette=French bread; Toast; Brown bread=Wholemeal=Whole wheat=Wholegrain=Whole wheat bread=Wheat bread
2: Sourdough; Naan; Pita=Pitta; Rye bread=Rye; Bagel; Ciabatta; Flatbread; Garlic bread; Croissant; Bun=Roll=Bread roll=Burger bun=Hot dog bun=Hamburger bun
3: Focaccia; Brioche; Tortilla; Pretzel; Banana bread; Cornbread; Soda bread; Pumpernickel; Challah; Crispbread=Knäckebröd=Knackebrod; Chapati=Roti; Breadstick=Grissini; English muffin; Multigrain; Gluten-free bread=Gluten free
4: Injera; Lavash; Paratha; Matzo=Matzah; Bao=Mantou; Arepa; Lefse; Damper; Bannock; Crumpet; Fougasse; Panettone; Stollen; Zopf; Pan de muerto; Pão de queijo=Pao de queijo; Simit; Pide; Khachapuri; Borodinsky; Vollkornbrot; Tiger bread; Milk bread=Shokupan; Melonpan; Anpan; Cottage loaf; Bloomer; Farl; Barmbrack; Bara brith; Laufabrauð=Laufabraud=Leaf bread; Flatkaka=Flatkökur=Flatbrauð=Flatbraud; Rúgbrauð=Rugbraud=Hverabrauð=Hverabraud; Malt loaf; Fry bread; Johnnycake; Hardtack; Pain de campagne; Pain au levain; Ficelle; Boule; Batard; Kaiser roll; Bolillo; Cuban bread; Pandesal; Roti canai; Appam; Puri; Bhatura; Kulcha; Sangak; Barbari; Taftan; Yufka; Bazlama; Markook; Khubz; Msemen; Limpa; Tunnbröd=Tunnbrod; Ruisleipä=Ruisleipa; Rieska; Graham bread; Spelt bread=Spelt; Potato bread; Oat bread; Monkey bread; Beer bread; Hot cross bun
no: Cake=Biscuit=Cookie>Baked, but not bread!`);
  Q('e-dog', 'animals', 'Name a dog breed', `
1: Labrador=Labrador Retriever=Lab=Black lab=Chocolate lab=Yellow lab; German Shepherd=Alsatian; Poodle=Standard Poodle=Toy Poodle=Miniature Poodle=Mini poodle; Bulldog=English Bulldog; Golden Retriever=Retriever; Chihuahua=Chiwawa; Husky=Siberian Husky
2: Pug; Dalmatian; Beagle; Rottweiler; Dachshund=Sausage dog=Wiener dog; French Bulldog=Frenchie; Border Collie=Collie; Boxer; Great Dane; Pitbull=Pit Bull=Pit Bull Terrier; Doberman=Dobermann; Yorkshire Terrier=Yorkie; Corgi=Welsh Corgi; Pomeranian; Shih Tzu; Cocker Spaniel=Spaniel=Cocker; Greyhound; St. Bernard=Saint Bernard
3: Jack Russell=Jack Russell Terrier; Shiba Inu=Shiba; Akita; Samoyed; Maltese; Schnauzer; Basset Hound; Bloodhound; Bernese Mountain Dog; Newfoundland; Chow Chow; Cavalier King Charles Spaniel=King Charles Spaniel=Cavalier; Whippet; Springer Spaniel; Bichon Frise=Bichon; Staffordshire Bull Terrier=Staffy=Staffie; Bull Terrier; Westie=West Highland White Terrier; Scottish Terrier=Scottie; Pointer; Irish Setter=Setter; Australian Shepherd; Alaskan Malamute=Malamute; Mastiff=English Mastiff; Sheepdog=Old English Sheepdog=Bobtail; Labradoodle; Cockapoo; Terrier; Icelandic Sheepdog=Íslenskur fjárhundur=Islenskur fjarhundur; Mutt=Mongrel=Mixed breed
4: Weimaraner; Vizsla; Rhodesian Ridgeback=Ridgeback; Shar Pei; Lhasa Apso; Pekingese; Papillon; Havanese; Basenji; Borzoi; Saluki; Afghan Hound; Irish Wolfhound=Wolfhound; Scottish Deerhound=Deerhound; Leonberger; Great Pyrenees; Kuvasz; Komondor; Puli; Keeshond; Schipperke; Affenpinscher; Miniature Pinscher=Pinscher; Cane Corso; Dogue de Bordeaux; Bullmastiff; Tibetan Mastiff; Boston Terrier; Cairn Terrier; Airedale=Airedale Terrier; Fox Terrier; Border Terrier; Norfolk Terrier; Norwich Terrier; Bedlington Terrier; Kerry Blue Terrier; Wheaten Terrier; Rat Terrier; Lakeland Terrier; Welsh Terrier; Irish Terrier; Sealyham Terrier; Skye Terrier; Dandie Dinmont; Brittany; English Setter; Gordon Setter; Chesapeake Bay Retriever; Flat-Coated Retriever; Nova Scotia Duck Tolling Retriever=Toller; Portuguese Water Dog; Lagotto Romagnolo=Lagotto; Belgian Malinois=Malinois; Belgian Shepherd; Dutch Shepherd; Australian Cattle Dog=Blue Heeler; Kelpie; Shetland Sheepdog=Sheltie; Bearded Collie; Rough Collie; Finnish Spitz; Finnish Lapphund; Norwegian Elkhound=Elkhound; Buhund=Norwegian Buhund; Lundehund; Swedish Vallhund; Japanese Spitz; Spitz; American Eskimo Dog; Chinese Crested; Xoloitzcuintli=Xolo; Italian Greyhound; Pharaoh Hound; Ibizan Hound; Coonhound; Foxhound; Harrier; Otterhound; Kangal; Anatolian Shepherd; Caucasian Shepherd; Boerboel; Tosa; Jindo; Chinook; Eurasier; Hovawart; Landseer; Maremma; Briard; Beauceron; Bouvier=Bouvier des Flandres; Löwchen=Lowchen; Coton de Tulear; Bolognese; Brussels Griffon=Griffon; Japanese Chin; Tibetan Terrier; Tibetan Spaniel; Clumber Spaniel; Field Spaniel; Water Spaniel; Maltipoo; Cavapoo; Goldendoodle; Puggle; Pomsky; American Bulldog; American Staffordshire Terrier=Amstaff; Greenland Dog; Karelian Bear Dog; Mudi; Pumi; Kooikerhondje; Stabyhoun; Wolfdog; Catahoula; Redbone; Plott Hound; Bluetick; Black Russian Terrier; Neapolitan Mastiff; Fila Brasileiro; Dogo Argentino; Presa Canario; Entlebucher; Appenzeller; Greater Swiss Mountain Dog; Giant Schnauzer; Miniature Schnauzer; Cardigan Corgi; Pembroke Corgi; German Pointer=German Shorthaired Pointer; Münsterländer=Munsterlander; Drever; Hamiltonstövare=Hamilton hound; Cesky Terrier; Glen of Imaal Terrier; Manchester Terrier; Parson Russell Terrier; Patterdale Terrier; Australian Terrier; Silky Terrier; Toy Fox Terrier; English Toy Spaniel; Spanish Water Dog; Barbet; Azawakh; Sloughi; Thai Ridgeback; Kai Ken; Hokkaido; Kishu; Shikoku
no: Wolf=Fox=Coyote=Dingo=Jackal>A wild cousin, not a dog breed!;Scooby-Doo=Scooby Doo=Snoopy=Pluto>A famous dog, but which breed?;Cat=Kitten>Wrong pet!`);
  Q('e-shark', 'animals', 'Name a kind of shark', `
1: Great white=Great white shark=White shark; Hammerhead=Great hammerhead; Tiger shark=Tiger
2: Whale shark; Bull shark=Bull; Mako=Shortfin mako; Reef shark=Blacktip reef shark=Grey reef shark=Whitetip reef shark
3: Nurse shark=Nurse; Basking shark=Basking; Greenland shark=Hákarl=Hakarl; Blue shark=Blue; Lemon shark=Lemon; Megalodon; Goblin shark=Goblin; Leopard shark=Leopard; Thresher=Thresher shark; Blacktip=Blacktip shark; Dogfish=Spiny dogfish
4: Wobbegong; Zebra shark; Cookiecutter=Cookiecutter shark; Frilled shark=Frilled; Megamouth; Porbeagle; Sand tiger=Sand tiger shark=Grey nurse; Oceanic whitetip=Whitetip; Angel shark=Angelshark; Sawshark=Saw shark; Bamboo shark; Epaulette shark=Epaulette; Horn shark; Port Jackson shark=Port Jackson; Catshark=Cat shark; Lantern shark=Lanternshark=Dwarf lanternshark; Sixgill=Sixgill shark; Sevengill=Sevengill shark; Salmon shark; Silky shark=Silky; Dusky shark=Dusky; Sandbar shark=Sandbar; Spinner shark=Spinner; Bonnethead; Carpet shark; Swell shark; Tope=School shark; Smoothhound=Houndshark; Sleeper shark=Pacific sleeper shark; Copper shark=Bronze whaler; Galapagos shark; Caribbean reef shark; Silvertip; Crocodile shark; Pygmy shark; Kitefin; Gulper shark; Bramble shark; Blind shark; Tasselled wobbegong; Longfin mako; Winghead; Daggernose; Ganges shark; Speartooth; Pyjama shark; Shy shark; Weasel shark; Nervous shark; Milk shark; Night shark; Blacknose
no: Dolphin=Orca=Killer whale=Whale>That's a mammal, not a shark!;Baby shark>Doo doo doo... a real one, please!;Stingray=Ray=Manta ray=Manta>A flat cousin, but not a shark!`);
  Q('e-bear', 'animals', 'Name a kind of bear', `
1: Polar bear=Polar=White bear=Ice bear; Brown bear=Brown; Panda=Giant panda=Panda bear; Grizzly=Grizzly bear
2: Black bear=American black bear=Black
3: Kodiak=Kodiak bear; Sun bear; Spectacled bear=Andean bear; Sloth bear
4: Moon bear=Asian black bear=Asiatic black bear; Cave bear; Short-faced bear; Kermode=Spirit bear; Gobi bear; Syrian brown bear; Himalayan brown bear; Cinnamon bear; Glacier bear; Pizzly=Grolar; Kamchatka brown bear; Eurasian brown bear; Atlas bear; Marsican brown bear; Ussuri brown bear
no: Koala>Not a bear! It's a marsupial.;Red panda>Not a bear, in spite of the name!;Teddy=Teddy bear=Gummy bear=Winnie the Pooh=Paddington>Cute, but a real one please!`);
  Q('e-insect', 'animals', 'Name an insect', `
1: Ant; Bee=Honeybee=Queen bee; Fly=Housefly; Butterfly; Mosquito; Wasp
2: Ladybird=Ladybug; Beetle; Grasshopper; Moth; Dragonfly; Cockroach=Roach; Flea; Cricket; Bumblebee
3: Termite; Praying mantis=Mantis; Hornet; Firefly=Lightning bug; Locust; Earwig; Stick insect; Aphid=Greenfly; Louse=Lice=Head louse; Caterpillar; Cicada; Bedbug=Bed bug; Midge; Horsefly; Gnat; Stag beetle; Dung beetle
4: Weevil; Mayfly; Damselfly; Lacewing; Silverfish; Stink bug=Shield bug; Water strider=Pond skater; Crane fly=Daddy long legs; Fruit fly; Tsetse fly=Tsetse; Hoverfly; Bluebottle=Blowfly; Botfly; Scarab; Rhinoceros beetle=Rhino beetle; Hercules beetle; Goliath beetle; Colorado beetle=Potato beetle; Bombardier beetle; Firebug; Leafhopper; Froghopper=Spittlebug; Katydid=Bush cricket; Mole cricket; Antlion; Caddisfly; Stonefly; Scorpionfly; Thrips; Whitefly; Scale insect; Mealybug; Leaf insect; Water boatman; Backswimmer; Assassin bug; Kissing bug; Glow worm=Glowworm; Silkworm; Hawk moth; Monarch=Monarch butterfly; Swallowtail; Red admiral; Painted lady; Peacock butterfly; Cabbage white; Atlas moth; Luna moth; Death's-head hawkmoth; Clothes moth; Yellowjacket; Carpenter ant; Fire ant; Bullet ant; Leafcutter ant=Leafcutter; Army ant; Carpenter bee; Mason bee; Sawfly; Ichneumon=Ichneumon wasp; Gall wasp; Tarantula hawk; Sandfly; Blackfly; Deer fly; Bristletail; Booklouse; Webspinner; Snakefly; Alderfly; Dobsonfly; Diving beetle; Whirligig beetle; Click beetle; Longhorn beetle; Jewel beetle; Ground beetle; Rove beetle; Tiger beetle; Blister beetle; Deathwatch beetle; Mealworm; Maggot; Grub; Emperor dragonfly; Giant weta=Weta; Chafer=Cockchafer; June bug; Harlequin ladybird; Planthopper; Lanternfly; Treehopper
no: Spider=Tarantula>Eight legs: that's an arachnid, not an insect!;Scorpion=Tick=Mite>An arachnid, not an insect!;Centipede=Millipede>Too many legs for an insect!;Worm=Earthworm=Slug=Snail>Not an insect!;Woodlouse>A crustacean, believe it or not!`);
  Q('e-tree', 'nature', 'Name a kind of tree', `
1: Oak=Oak tree=Dark oak; Pine=Pine tree; Palm=Palm tree; Apple=Apple tree; Christmas tree=Fir
2: Birch=Birch tree; Maple; Willow=Weeping willow; Spruce; Cherry=Cherry tree=Cherry blossom=Sakura; Olive; Beech; Elm; Coconut=Coconut palm=Coconut tree
3: Ash; Cedar; Redwood=Sequoia=Giant sequoia; Chestnut=Horse chestnut=Conker tree; Poplar; Sycamore; Eucalyptus=Gum tree; Cypress; Baobab=Boab; Yew; Rowan=Mountain ash; Aspen; Larch; Walnut; Hazel; Holly; Magnolia; Mahogany; Lemon tree=Lemon; Orange tree=Orange; Pear=Pear tree; Plum=Plum tree; Fig=Fig tree; Banyan; Juniper; Teak; Ebony; Rubber tree=Rubber
4: Alder; Hawthorn; Hornbeam; Linden=Lime tree=Lime; Acacia; Monkey puzzle; Ginkgo; Jacaranda; Hemlock; Hickory; Cottonwood; Dogwood; Mangrove; Balsa; Sandalwood; Mango=Mango tree; Avocado=Avocado tree; Cork oak=Cork; Douglas fir; Scots pine; Stone pine; Bristlecone pine=Bristlecone; Lodgepole pine; Norway spruce; Sitka spruce; Silver birch; Downy birch; Dwarf birch; Tea-leaved willow; Black poplar; Plane=London plane; Tulip tree; Catalpa; Laburnum; Elder; Blackthorn; Crab apple; Medlar; Quince; Mulberry; Pomegranate; Peach=Peach tree; Apricot; Almond; Pecan; Cashew; Pistachio; Macadamia; Brazil nut; Cacao=Cocoa; Date palm; Oil palm; Joshua tree; Dragon tree=Dragon blood tree; Kauri; Totara; Rimu; Kapok; Neem; Frankincense; Myrrh; Cinnamon; Nutmeg; Clove; Camphor; Tamarind; Jackfruit; Breadfruit; Durian; Lychee; Papaya; Guava; Carob; Locust=Black locust; Tamarack; Tupelo; Sassafras; Sweetgum; Buckeye; Basswood; Boxelder; Osage orange; Pawpaw; Persimmon; Zelkova; Paulownia; Wollemi pine=Wollemi; Dawn redwood; Bald cypress; Leyland cypress=Leylandii; Thuja=Arborvitae; Whitebeam; Wild service tree; Wych elm; Field maple; Sugar maple; Red maple; Japanese maple; Holm oak; Sessile oak; Red oak; White oak; Live oak; Rosewood; Ironwood; Lignum vitae; Wattle; Banksia; Bottlebrush; Paperbark; Tea tree; Jarrah; Karri; Flame tree; Rain tree=Monkeypod; Bodhi tree=Sacred fig=Peepal; Strangler fig; Umbrella thorn; Marula; Sausage tree; Mopane; Argan
no: Rose=Tulip=Daisy>That's a flower, not a tree!;Family tree>Ha! One with leaves, please.;Bamboo>A giant grass, believe it or not!;Banana=Banana tree>A giant herb, not a tree!;Cactus>Prickly, but not a tree!
strip: trees?$`);
  Q('e-flower', 'nature', 'Name a flower', `
1: Rose=Red rose=White rose=Rose flower; Tulip; Daisy; Sunflower; Dandelion
2: Lily; Daffodil; Orchid; Poppy; Lavender; Buttercup; Violet; Carnation; Bluebell; Lotus
3: Iris; Pansy; Marigold; Snowdrop; Peony; Hyacinth; Chrysanthemum; Geranium; Jasmine; Hibiscus; Forget-me-not; Crocus; Petunia; Foxglove; Primrose; Water lily; Lilac; Magnolia; Cherry blossom=Sakura; Narcissus; Hydrangea; Begonia; Dahlia; Clover; Heather; Thistle; Edelweiss; Venus flytrap
4: Anemone; Azalea; Camellia; Freesia; Gardenia; Gladiolus; Honeysuckle; Lupin=Lupine; Nasturtium; Zinnia; Aster; Cosmos; Delphinium; Hollyhock; Snapdragon=Antirrhinum; Sweet pea; Wisteria; Rhododendron; Fuchsia; Gerbera; Cornflower; Cowslip; Columbine=Aquilegia; Bleeding heart; Bird of paradise; Protea; Plumeria=Frangipani; Bougainvillea; Amaryllis; Poinsettia; Passion flower; Morning glory; Lily of the valley; Baby's breath=Gypsophila; Yarrow; Verbena; Phlox; Lobelia; Impatiens=Busy Lizzie; Ranunculus; Hellebore=Christmas rose; Tansy; Mallow; Campion=Moss campion; Saxifrage; Gentian; Arctic poppy; Mountain avens=Holtasóley=Holtasoley; Angelica; Chamomile=Camomile; Goldenrod; Calendula; Oleander; Wallflower; Alyssum; Agapanthus; Allium; Alstroemeria; Lisianthus; Sweet William; Dianthus; Clematis; Jonquil; Periwinkle; Speedwell; Stitchwort; Celandine; Wood anemone; Meadowsweet; Ragwort; Fireweed=Rosebay willowherb; Harebell; Thrift=Sea pink; Corpse flower=Titan arum; Rafflesia; Tiger lily; Calla lily; Peace lily; Black-eyed Susan; Coneflower=Echinacea; Bluebonnet; Indian paintbrush; Trillium; Lady's slipper; Monkshood=Aconite; Larkspur; Love-in-a-mist=Nigella; Scabious; Heliotrope; Tuberose; Ylang-ylang; Kangaroo paw; Waratah; Sturt's desert pea; King protea; Cherry plum; Orange blossom; Apple blossom; Mimosa; Saffron crocus; Safflower; Borage; Squill; Fritillary=Snake's head fritillary; Daylily; Hosta; Canna; Crown imperial
no: Oak=Pine=Birch>That's a tree!;Flour>Ha! The kind that grows, please.;Grass=Moss=Fern>Green, but no flower!`);
  Q('e-gem', 'nature', 'Name a gemstone (a precious or pretty stone)', `
1: Diamond=Black diamond=Pink diamond; Ruby; Emerald; Sapphire
2: Pearl; Amethyst; Opal; Jade; Topaz; Crystal=Quartz=Rock crystal
3: Turquoise; Amber; Garnet; Aquamarine; Onyx; Obsidian; Moonstone; Lapis lazuli=Lapis; Rose quartz; Tiger's eye=Tigers eye; Agate; Peridot; Jasper; Citrine; Coral
4: Tanzanite; Tourmaline; Zircon; Spinel; Alexandrite; Malachite; Beryl; Morganite; Kunzite; Iolite; Labradorite; Sunstone; Bloodstone=Heliotrope; Carnelian; Chalcedony; Chrysoprase; Aventurine; Hematite; Pyrite=Fool's gold; Rhodonite; Rhodochrosite; Sodalite; Fluorite; Azurite; Jet; Larimar; Moldavite; Howlite; Kyanite; Chrysoberyl; Cat's eye; Tsavorite; Demantoid; Benitoite; Painite; Red beryl=Bixbite; Heliodor; Ametrine; Smoky quartz; Sardonyx; Zoisite; Sphene=Titanite; Apatite; Diopside; Charoite; Sugilite; Seraphinite; Unakite; Amazonite; Nephrite; Jadeite; Mother of pearl=Nacre; Ammolite; Taaffeite; Jeremejevite; Grandidierite; Musgravite; Cubic zirconia=Zirconia; Moissanite; Star sapphire; Fire opal; Black opal; Iceland spar; Pietersite; Prehnite; Serpentine; Shungite; Selenite; Celestite; Angelite; Lepidolite; Chrysocolla; Dumortierite; Scapolite; Danburite; Andalusite; Enstatite; Sillimanite; Padparadscha; Rubellite; Paraíba=Paraiba; Indicolite; Hiddenite; Goshenite
no: Gold=Silver=Platinum>A precious metal, not a stone!;Glass>Not quite a gem!;Rock=Stone=Pebble>Too plain! A sparkly one, please.`);
  Q('e-metal', 'science', 'Name a metal', `
1: Gold; Silver; Iron; Steel; Copper
2: Aluminium=Aluminum; Bronze; Tin; Lead; Platinum; Brass; Titanium; Zinc; Nickel; Mercury=Quicksilver
3: Chrome=Chromium; Magnesium; Sodium; Potassium; Calcium; Lithium; Uranium; Tungsten=Wolfram; Cobalt; Plutonium; Pewter; Stainless steel; Cast iron
4: Manganese; Palladium; Iridium; Osmium; Rhodium; Ruthenium; Gallium; Bismuth; Cadmium; Barium; Beryllium; Caesium=Cesium; Rubidium; Strontium; Radium; Francium; Scandium; Vanadium; Zirconium; Niobium; Molybdenum; Technetium; Indium; Hafnium; Tantalum; Rhenium; Thallium; Polonium; Thorium; Neodymium; Lanthanum; Cerium; Europium; Gadolinium; Yttrium; Ytterbium; Terbium; Erbium; Holmium; Dysprosium; Samarium; Praseodymium; Promethium; Lutetium; Thulium; Actinium; Protactinium; Neptunium; Americium; Curium; Einsteinium; Electrum; Solder; Nichrome; Duralumin; Invar; Wrought iron; Pig iron; Sterling silver; White gold; Rose gold; Gunmetal; Cupronickel; Nitinol; Amalgam; Bell metal; Constantan; Monel; Inconel; Zamak; Galinstan; Rose's metal; Wood's metal; Nordic gold; Britannia metal
no: Diamond=Wood=Plastic=Glass=Carbon=Stone>Hard, but not a metal!;Heavy metal=Rock>That's music!;Silicon=Arsenic=Boron=Germanium=Antimony>A metalloid: half metal, half not!`);
  Q('e-strings', 'music', 'Name a musical instrument with strings', `
1: Guitar=Acoustic guitar; Violin=Fiddle=Fiðla=Fidla; Piano=Grand piano=Upright piano; Harp
2: Cello; Bass=Bass guitar=Electric bass; Electric guitar; Ukulele; Banjo; Double bass=Contrabass=Upright bass
3: Viola; Mandolin; Sitar; Lute; Harpsichord; Lyre; Zither; Balalaika
4: Dulcimer; Koto; Erhu; Oud; Bouzouki; Shamisen; Pipa; Guzheng; Kora; Hurdy-gurdy; Autoharp; Clavichord; Theorbo; Viola da gamba=Viol; Cittern; Charango; Cuatro; Dobro; Pedal steel=Steel guitar=Lap steel; Sarod; Veena; Tanpura=Tambura; Santoor=Santur; Kantele; Nyckelharpa; Hardanger fiddle; Langspil; Rebab; Rebec; Kemenche; Saz=Baglama; Tar; Dutar; Dombra; Domra; Gusli; Bandura; Cimbalom; Psaltery; Mandola; Mandocello; Tiple; Vihuela; Guitarrón=Guitarron; Requinto; Bandurria; Laúd=Laud; Berimbau; Ngoni; Valiha; Đàn bầu=Dan bau; Đàn tranh=Dan tranh; Gayageum; Geomungo; Haegeum; Guqin; Yangqin; Ruan; Sanxian; Biwa; Morin khuur=Horsehead fiddle; Sarangi; Esraj; Dilruba; Ektara; Rubab; Crwth; Baryton; Octobass; Chapman Stick; Harp guitar; Baritone guitar; Twelve-string guitar=12-string guitar; Resonator guitar; Banjolele; Guitalele; Bass ukulele; Electric violin; Spinet; Virginal; Washtub bass; Diddley bow; Aeolian harp; Tro; Kobza; Tamburica; Gadulka; Gusle; Lira=Lyra; Kamancheh; Qanun=Kanun; Setar; Tanbur
no: Drum=Drums=Flute=Trumpet=Saxophone>No strings on that one!`);
  Q('e-dance', 'art', 'Name a style of dance', `
1: Ballet; Hip hop=Hip-hop; Salsa; Tango; Waltz
2: Breakdance=Breakdancing=Breaking; Tap=Tap dance=Tap dancing; Disco; Jazz=Jazz dance; Ballroom; Line dance=Line dancing; Belly dance=Belly dancing; Street dance=Street; Samba; Zumba; Twerking=Twerk; Dab=Dabbing
3: Flamenco; Swing; Cha-cha=Cha cha cha=Cha-cha-cha; Rumba; Foxtrot; Contemporary=Modern=Modern dance; Polka; Folk dance=Folk; Irish dance=Riverdance; Limbo; Twist; Moonwalk; Jive; Quickstep; Paso doble; Latin; Square dance; Can-can=Cancan; Macarena; Conga; Hula; K-pop; Cheerleading=Cheer; Pole dance=Pole dancing
4: Lindy hop; Charleston; Jitterbug; Bolero; Mambo; Merengue; Bachata; Cumbia; Kizomba; Lambada; Bossa nova; Capoeira; Viennese waltz; Mazurka; Polonaise; Minuet; Gavotte; Quadrille; Tarantella; Fandango; Sevillanas; Jota; Sardana; Sirtaki; Hora; Kolo; Czardas=Csárdás; Hopak; Cossack dance=Kazachok; Morris dance=Morris; Maypole; Ceilidh; Highland fling=Highland dance; Jig; Reel; Hornpipe; Clogging=Clog dance; Step dance; Stepping; Krump=Krumping; Popping; Locking; Voguing=Vogue; Waacking; House; Shuffle=Shuffling; Tutting; Robot; Electric slide; Hustle; Bhangra; Bharatanatyam; Kathak; Kathakali; Odissi; Garba; Bollywood; Kabuki; Butoh; Bon odori; Lion dance; Dragon dance; Haka; Poi; Tinikling; Legong; Kecak; Dabke; Whirling=Sufi whirling; Gumboot; Azonto; Kuduro; Soca; Dancehall; Reggaeton; Calypso; Rock and roll=Rock 'n' roll; Boogie-woogie=Boogie; Shag; Bop; Two-step; Schottische; Vikivaki; Hambo; Polska; Halling; Galop; Contra dance; Barn dance; Pogo; Mosh=Moshing; Skanking; Floss; Worm; Hokey cokey=Hokey pokey; Cha cha slide; Cupid shuffle; Acro=Acro dance; Lyrical; Pointe; Fan dance; Sword dance; Tanoura; Schuhplattler; Ländler=Landler; Zouk; Forró=Forro; Frevo; Maxixe; Milonga; Cueca; Marinera; Joropo; Danzón=Danzon; Pachanga; Boogaloo; Jazz funk
no: Just Dance>That's a game! Which style?
strip: dance$;dancing$`);
  Q('e-martial', 'sport', 'Name a martial art or fighting sport', `
1: Karate; Judo; Boxing; Kung fu; Taekwondo
2: Wrestling; MMA=Mixed martial arts=UFC; Jiu-jitsu=Jujitsu=Ju-jitsu=Brazilian jiu-jitsu=BJJ=Jujutsu; Kickboxing; Sumo=Sumo wrestling; Fencing
3: Muay Thai=Thai boxing; Aikido; Tai chi; Krav Maga; Capoeira; Kendo; Ninjutsu; Glíma=Glima; Street fighting=Street fight
4: Sambo; Savate; Wing Chun; Hapkido; Kenjutsu; Iaido; Kyudo; Naginata=Naginatajutsu; Jeet Kune Do; Wushu; Sanda=Sanshou; Shaolin=Shaolin kung fu; Baguazhang; Xingyiquan; Kali=Eskrima=Arnis; Silat=Pencak silat; Kalaripayattu; Lethwei; Bokator; Vovinam; Tang Soo Do; Taekkyon; Ssireum; Kyokushin; Shotokan; Goju-ryu; Wado-ryu; Kenpo=Kempo; Shorinji Kempo; Systema; Pankration; Greco-Roman wrestling=Greco-Roman; Freestyle wrestling; Catch wrestling; Shuai jiao; Bartitsu; Bando; Dambe; Laamb; Kurash; Schwingen; Yağlı güreş=Oil wrestling; Bökh=Mongolian wrestling; Kushti=Pehlwani; Gatka; HEMA; Singlestick; Quarterstaff; Bojutsu; Jojutsu; Jodo; Nunchaku; Sojutsu; Kobudo; Luta livre; Vale tudo; Shoot wrestling=Shootfighting; Combat sambo; Bare-knuckle boxing; Drunken boxing=Drunken fist=Zui quan; Praying mantis kung fu; Hung Gar; Choy Li Fut; Yoseikan; Daito-ryu; Canne de combat; Stick fighting; Nguni stick fighting; Musti-yuddha; Pradal serey; Muay boran; Tomoi; Sikaran; Yaw-yan; Hwa Rang Do; Kuk Sool Won; Gongkwon Yusul; Grappling; Submission wrestling
no: Yoga=Chess=Football>No fighting in that!`);
  Q('e-cardgame', 'games', 'Name a card game', `
1: Poker; Uno=Uno flip=Uno no mercy; Solitaire=Patience; Snap; Go Fish=Veiðimaður=Veidimadur=Fish
2: Blackjack=21=Twenty-one=Vingt-et-un=Vingt et un; Rummy; Bridge; Old Maid=Svarti Pétur=Svarti Petur=Black Peter; Crazy Eights; War; Hearts; Pokémon=Pokemon=Pokémon TCG=Pokémon cards; Texas Hold'em=Texas Holdem
3: Gin rummy=Gin; Spades; Cheat=Bluff=BS; Whist=Vist; Cribbage; Canasta; Baccarat; Magic: The Gathering=Magic=MTG; Yu-Gi-Oh=Yugioh; Exploding Kittens; Cards Against Humanity; Top Trumps; Happy Families; President=Presidents=Scum; Spit=Speed; Pontoon; Olsen Olsen=Olsen; Hearthstone; Memory=Concentration=Pairs; Phase 10; Skip-Bo; Dobble=Spot It; Dos; Cambio; What Do You Meme?
4: Euchre; Pinochle; Piquet; Bezique; Skat; Tarot=Tarock; Belote; Durak; Briscola; Scopa; Tressette; Klaverjassen; Jass; Sheepshead=Schafkopf; Doppelkopf; Mau-Mau=Mau Mau; Switch; Rook; Pitch; Oh Hell; Five hundred=500; Napoleon=Nap; Loo; Brag=Three-card brag; Faro; Red dog; Chemin de fer; Casino=Cassino=Kasína=Kasina; Beggar-my-neighbour=Beggar my neighbour; Slapjack; Egyptian Ratscrew; Kings in the Corner; Golf; Spoons; Pig; James Bond; Nertz=Racing Demon; Klondike; FreeCell; Spider=Spider Solitaire; Pyramid; Tri Peaks; Clock patience=Clock; Omaha; Stud=Seven-card stud; Draw poker=Five-card draw; Razz; Pai Gow; Teen Patti; Tichu; Dou dizhu; Big Two=Pusoy=Pusoy Dos; Hanafuda=Koi-Koi; Karuta; Daifugo; Truco; Mus; Tute; Chinchón=Chinchon; Conquian; Tonk; Bid whist; Calypso; Ombre; Quadrille; Écarté=Ecarte; Bourré=Boure; Pedro; Sixty-six=66; Schnapsen; Marriage; Thousand; Preferans=Preference; Vint; Kaiser; Gúrka=Gurka; Langavitleysa; Rússi=Russi; Félagsvist=Felagsvist; Þjófur=Thjofur; Sushi Go; Love Letter; Coup; The Mind; Hanabi; Dominion; Munchkin; Fluxx; Saboteur; Bang!=Bang; Citadels; Sleeping Queens; Taco Cat Goat Cheese Pizza; Monopoly Deal; Unstable Unicorns; Set; Mille Bornes; Pit; Racko; Flinch; Dutch Blitz; Ligretto; Bohnanza; 6 nimmt!=6 nimmt=Take 5; No Thanks!=No Thanks; Lost Cities; The Crew; Skull; Jaipur; Star Realms; Gwent; Legends of Runeterra; Marvel Snap; Slay the Spire; Balatro; Lorcana; Digimon; Flesh and Blood; KeyForge; Netrunner; One Piece; Palace; Kemps; Mao; Nines; Thirty-one=31; Sevens=Fan Tan; Newmarket; Chase the Ace; Pishti; Tarneeb; Trex; Baloot; Basra; Seep; Twenty-eight=28; Mendikot; Cuarenta; Tong-its; Zheng Shangyou; Sueca; Bisca; Tablanette; Schwimmen; Zsírozás=Zsirozas; Ulti; Mariáš=Marias; Manni; Kani
no: Chess=Monopoly=Ludo>That's a board game: no cards!`);
  Q('e-boardgame', 'games', 'Name a board game', `
1: Monopoly=Monopoly junior; Chess; Scrabble; Cluedo=Clue; Ludo
2: Checkers=Draughts; Snakes and Ladders=Chutes and Ladders; Risk; Catan=Settlers of Catan; Trivial Pursuit=Trivia; Battleship=Battleships; Connect 4=Connect Four; Backgammon; The Game of Life=Game of Life=Life; Guess Who; Exploding Kittens
3: Operation; Mouse Trap=Mousetrap; Pictionary; Ticket to Ride; Carcassonne; Go; Othello=Reversi; Twister; Jenga; Stratego; Sorry!=Sorry; Candy Land=Candyland; Dungeons & Dragons=D&D=Dungeons and Dragons=DnD; Pandemic; Hungry Hungry Hippos=Hungry Hippos; Mastermind; Cranium; Articulate; Taboo; Yahtzee=Yatzy; Mahjong; Dominoes=Domino; Bingo; Trouble=Frustration; Scotland Yard; Labyrinth; Codenames; Azul; Wingspan; Rummikub; Parcheesi=Parchís=Parchis; Chinese checkers=Sternhalma; Tic-tac-toe=Noughts and crosses; Sequence; Partners; Hedbanz=Headbanz
4: Terraforming Mars; Gloomhaven; Scythe; Agricola; Puerto Rico; Power Grid; 7 Wonders; Dominion; Splendor; Kingdomino; Patchwork; Cascadia; Everdell; Root; Brass=Brass Birmingham; Spirit Island; Twilight Imperium; Twilight Struggle; Diplomacy; Axis & Allies=Axis and Allies; Betrayal at House on the Hill=Betrayal; Dixit; Mysterium; Dead of Winter; Small World; King of Tokyo; Takenoko; Sagrada; Photosynthesis; Blokus; Qwirkle; Hive; Santorini; Quoridor; Quarto; Abalone; Shogi; Xiangqi; Mancala=Oware=Kalaha=Kalah; Nine men's morris=Mill; Fox and geese; Hnefatafl=Tafl; Senet; Royal Game of Ur; Pachisi; Carrom; Crokinole; Subbuteo; Kerplunk; Buckaroo; Pop-up Pirate; Don't Break the Ice; Perfection; Boggle; Upwords; Balderdash; Scattergories; Outburst; Apples to Apples; Telestrations; Wits & Wagers; Screwball Scramble; Downfall; Atmosfear=Nightmare; HeroQuest; Talisman; Warhammer; Blood Bowl; Space Hulk; Descent; Arkham Horror; Eldritch Horror; Mansions of Madness; Elder Sign; Zombicide; Nemesis; Cosmic Encounter; Acquire; Careers; Payday; Hotel=Hotels; Ghost Castle; Escape from Colditz; Kensington; Ingenious; Tsuro; Tokaido; Lords of Waterdeep; Stone Age; Castles of Burgundy; Concordia; Great Western Trail; Ark Nova; Viticulture; Lost Ruins of Arnak; Dune: Imperium=Dune; Clank!=Clank; Quacks of Quedlinburg=Quacks; Camel Up; Colt Express; Flamme Rouge; Formula D; Heat=Heat: Pedal to the Metal; Forbidden Island; Forbidden Desert; Hanamikoji; Onitama; Tak; Yinsh; Tzaar; Pente; Gomoku; Halma; Aggravation; Wahoo; Malefiz; Mensch ärgere Dich nicht=Mensch argere Dich nicht; Fia; Hex; Lines of Action; Arimaa; Fanorona; Surakarta; Alquerque; Latrunculi; Chaturanga; Makruk; Janggi; Game of the Goose=Goose; Tantrix; Rush Hour; Cathedral; Pentago; Kamisado; Gobblet; Coup; The Resistance=Avalon; Werewolf=Mafia; Wavelength; Just One; Decrypto; Concept; Machi Koro; Istanbul; Five Tribes; Alhambra; Village; Orléans=Orleans; Le Havre; Caylus; Tigris and Euphrates; El Grande; Ra; Samurai; Through the Desert; Modern Art; Medici; Hey, That's My Fish!; Survive=Escape from Atlantis; Fireball Island; Dark Tower; Crossfire; Stay Alive; Risk Legacy; Pandemic Legacy; Gloomhaven Jaws of the Lion=Jaws of the Lion; Frosthaven; Unlock; Exit; Útvegsspilið=Utvegsspilid; Hættuspil=Haettuspil; Fimbulfamb; Party Alias=Alias; Bezzerwizzer; Zooloretto
no: Poker=Uno=Solitaire>That's a card game: no board!;Fortnite=Minecraft=Roblox>That's a video game!`);
  Q('e-social', 'brands', 'Name a social media app or site', `
1: TikTok; Instagram=Insta=IG; Snapchat=Snap; Facebook=FB; YouTube=YT
2: X=Twitter; WhatsApp; Discord; Reddit; Pinterest; Messenger=Facebook Messenger
3: LinkedIn; Twitch; Telegram; Threads; BeReal; Tumblr; WeChat; Bluesky; Mastodon; Signal; Skype; Vine; Myspace
4: Weibo; Douyin; QQ; Line; KakaoTalk; Viber; VK=VKontakte; Odnoklassniki; Xiaohongshu=RedNote=Little Red Book; Kuaishou; Bilibili; Likee; Kwai; Triller; Lemon8; Clubhouse; Nextdoor; Quora; Flickr; Imgur; 9GAG; DeviantArt; Letterboxd; Goodreads; Strava; Yik Yak; Musical.ly=Musically; Periscope; Google Plus; Bebo; Friendster; Orkut; Hi5; Friends Reunited; Classmates; LiveJournal; Xanga; MSN=MSN Messenger; ICQ; AIM; Kik; Houseparty; Ask.fm=Askfm; Formspring; Path; Ello; Peach; Vero; Parler; Truth Social; Minds; Diaspora; Pixelfed; Lemmy; Nostr; Substack; Medium; Patreon; Kick; Rumble; Dailymotion; Vimeo; Caffeine; Trovo; Steam; Roblox; Habbo=Habbo Hotel; Club Penguin; Second Life; IMVU; VRChat; Gather; Slack; Teams; GroupMe; Zalo; imo; Hike; ShareChat; Koo; Taringa; Tuenti; StudiVZ; Hyves; Skyrock; Mixi; Cyworld; Renren; Douban; Tieba=Baidu Tieba; Zhihu; Plurk; Foursquare=Swarm; Yelp; Ravelry; Cara; Behance; Dribbble; SoundCloud; Bandcamp; Last.fm; Genius; Wattpad; Amino; Spill; Hive Social=Hive; Cohost; Locket; Poparazzi; Dispo; Zenly; Marco Polo; Meetup; Couchsurfing; Stack Overflow; GitHub; Digg; Slashdot; Hacker News; Fark; Neopets; Gaia Online; Viadeo; Xing; Messages=iMessage; FaceTime; Zoom; Google Chat=Hangouts; Airtime
no: Netflix=Spotify=Amazon>Not social media!;Google=Bing>That's a search engine, not social media!
no: hello>Hi! Now name an app.`);
  Q('e-car', 'brands', 'Name a car brand', `
1: Toyota; Tesla; BMW; Ford; Mercedes=Mercedes-Benz=Benz=AMG; Volkswagen=VW; Ferrari
2: Audi; Honda; Lamborghini=Lambo; Porsche; Volvo; Nissan; Kia; Hyundai; Mazda; Renault; Peugeot; Fiat; Jeep; Land Rover=Range Rover; Chevrolet=Chevy; Skoda=Škoda; Suzuki; Subaru; Mini=Mini Cooper; Bugatti; Rolls-Royce=Rolls Royce=Rolls
3: Lexus; Jaguar; Bentley; Aston Martin; McLaren; Maserati; Alfa Romeo; Citroën=Citroen; Opel; Vauxhall; Seat; Dacia; Mitsubishi; Dodge; Cadillac; Chrysler; Saab; Polestar; BYD; MG; Smart=Smart car; Lotus; Koenigsegg; Pagani; Lada; Isuzu; Buick; GMC; Ram; Lincoln; Infiniti; Acura; Genesis; Cupra; Hummer; Rivian
4: Lucid; Fisker; Nio; Xpeng; Geely; Great Wall=GWM; Chery; Zeekr; Li Auto; Lynk & Co=Lynk and Co; Hongqi; Wuling; Tata; Mahindra; Maruti=Maruti Suzuki; Proton; Perodua; SsangYong=KGM; Daewoo; Daihatsu; Datsun; Scion; Pontiac; Oldsmobile; Saturn; Plymouth; Mercury; DeLorean; Studebaker; Packard; Duesenberg; Tucker; AMC; Rover; Austin; Morris; Triumph; Hillman; Sunbeam; Riley; Wolseley; Reliant; TVR; Morgan; Caterham; Ariel; Noble; Bristol; Jensen; Lagonda; Daimler; Maybach; Trabant; Wartburg; Borgward; Horch; NSU; DKW; Auto Union; Alpina; Brabus; Abarth; Lancia; Autobianchi; De Tomaso; Iso; Bizzarrini; Pininfarina; Alpine; DS=DS Automobiles; Simca; Talbot; Panhard; Delahaye; Rimac=Bugatti Rimac; Spyker; Donkervoort; DAF; Tatra; Zastava=Yugo; Moskvitch; GAZ=Volga; UAZ; ZAZ; Holden; Hispano-Suiza; Pegaso; Ligier; Aixam; Microcar; Venturi; Hennessey; Saleen; Shelby; SSC; Rezvani; Karma; VinFast; Togg; Ineos; Aiways; Leapmotor; Ora; Haval; Jaecoo; Omoda; Maxus; Changan; Dongfeng; FAW; SAIC; BAIC; GAC; JAC; Roewe; Denza; Yangwang; Avatr; Seres; Voyah; Xiaomi; Afeela=Sony Honda=Sony Honda Mobility; Canoo; Lordstown; Faraday Future; Aptera; Bollinger; Scout; Checker; Hudson; Nash; Willys; Kaiser; DeSoto; Edsel; Stutz; Cord; Auburn; Pierce-Arrow; Bricklin; Vector; Panoz; Mosler; Zenvo; W Motors; Gumpert; Wiesmann; Artega; Melkus; Marcos; Ginetta; Radical; BAC; Westfield; Ultima; Lister; AC; Allard; Alvis; Armstrong Siddeley; Singer; Humber; Vanden Plas; Peel; Messerschmitt; Goggomobil; Zündapp=Zundapp; Steyr; Puch; Innocenti; Cizeta; Dallara; Mazzanti; Italdesign; Zagato; Bertone; Hindustan=Hindustan Motors; Iran Khodro=IKCO; Saipa; Troller; Puma; Gurgel; Marussia; Aurus; Dartz; Arrinera; FSO=Polski Fiat; Syrena; Oltcit; ARO; Tofaş=Tofas; Anadol; Bufori; Elfin; Bolwell
no: Yamaha=Harley-Davidson=Harley=Ducati=Kawasaki>That's a motorbike brand!;Uber>That's a taxi app!;Hot Wheels>Too small to drive!`);
  Q('e-sportswear', 'brands', 'Name a sports clothing or sports shoe brand', `
1: Nike=Air max; Adidas=Adidas originals=Yeezy; Puma
2: Under Armour; New Balance; Reebok; Jordan=Air Jordan=Nike Jordan; Converse; Vans; Fila; Crocs
3: Asics; Umbro; Champion; Kappa; Lululemon; Gymshark; Skechers; The North Face=North Face; Speedo; Hummel; Diadora; Lacoste; Mizuno; Hoka; On=On Running=On cloud; Salomon; Columbia; Patagonia; Ellesse; Slazenger; Decathlon; Mitre; Joma; Macron; Castore; Errea=Erreà; 66°North=66 North=66 Nordur=66°Norður; Timberland
4: Brooks; Saucony; Le Coq Sportif; Lotto; Sergio Tacchini; Fred Perry; Wilson; Head; Babolat; Yonex; Prince; Dunlop; Kelme; Uhlsport; Jako; Erima; Admiral; Patrick; Hi-Tec; Gola; K-Swiss; Karhu; Li-Ning; Anta; Peak; 361 Degrees=361; Xtep; Onitsuka Tiger; Descente; Arena; TYR; Zoggs; Canterbury; Gilbert; Kooga; Rhino; Gray-Nicolls; Kookaburra; Russell Athletic; Starter; Rawlings; Easton; Bauer; CCM; Warrior; Spalding; Select; Derbystar; Penalty; Topper; Olympikus; Athleta; Alo=Alo Yoga; Sweaty Betty; Fabletics; Outdoor Voices; Vuori; Rhone; Ten Thousand; Tracksmith; Altra; Merrell; Inov-8=Inov8; La Sportiva; Scarpa; Arc'teryx=Arcteryx; Mammut; Helly Hansen; Berghaus; Rab; Montane; Haglöfs=Haglofs; Fjällräven=Fjallraven; Peak Performance; Craft; Odlo; Björn Borg=Bjorn Borg; Karrimor; Lonsdale; Everlast; Venum; Hayabusa; Tapout; Bad Boy; Cleto Reyes; Oakley; Rapha; Castelli; Assos; Pearl Izumi; Giro; Shimano; Sidi; Burton; Quiksilver; Billabong; Rip Curl; O'Neill=ONeill; Volcom; DC=DC Shoes; Etnies; Element; Roxy; Hurley; Capelli; Givova; Legea; Nivia; 2XU; Skins; BV Sport; Compressport; Stance; Mitchell & Ness=Mitchell and Ness; New Era; Fanatics; Majestic; Reusch; Donnay; Kipsta; Kalenji; Domyos; Quechua; Cintamani; ZO-ON=Zo On; Icewear; Stanno; Masita; Robey; Saller; Swix; Bjørn Dæhlie=Dæhlie=Daehlie; Kari Traa; Rossignol; Atomic; Fischer; Spyder; Bogner
no: Gucci=Prada=Zara=H&M>Fashion, but not sport!`);
  Q('e-code', 'science', 'Name a programming language', `
1: Python; JavaScript=JS; Java; C++=CPP; Scratch
2: C; C#=C Sharp=CSharp; PHP; Swift; Ruby; SQL
3: Go=Golang; Rust; Kotlin; TypeScript=TS; Lua; R; Perl; BASIC=Visual Basic=VB; Pascal; Assembly=Assembler=Machine code; MATLAB; Bash=Shell; Dart; Scala; Objective-C=Objective C; Fortran; COBOL
4: Haskell; Lisp=Common Lisp; Prolog; Erlang; Elixir; Clojure; F#=F Sharp; OCaml; Scheme; Racket; Julia; Zig; Nim; Crystal; Ada; ALGOL; APL; Smalltalk; Simula; Logo; Delphi; Groovy; PowerShell; Tcl; Awk; Sed; Forth; PostScript; Malbolge; Whitespace; LOLCODE; Befunge; Piet; INTERCAL; Verilog; VHDL; Solidity; Vyper; GDScript; Haxe; ActionScript; CoffeeScript; Elm; PureScript; ReScript=ReasonML=Reason; Idris; Agda; Coq=Rocq; Lean; Mercury; Eiffel; Modula-2=Modula; Oberon; PL/I=PL1=PL/1; RPG; ABAP; X10; Pony; Rebol; SNOBOL; Wolfram=Wolfram Language=Mathematica; Maple; Octave; SAS; Stata; LabVIEW; Scilab; Ladder logic; GLSL; HLSL; WebAssembly=WASM; XSLT; XQuery; Datalog; Cypher; SPARQL; PL/SQL=PLSQL; T-SQL=TSQL; Hopscotch; Blockly; Snap!; Kodu; Small Basic; QBasic; Turbo Pascal; Object Pascal; Visual FoxPro=FoxPro; dBase; Clipper; HyperTalk; AppleScript; AutoHotkey; AutoIt; VBScript; JScript; Monkey C; AngelScript; MoonScript; Luau; Gleam; Limbo; BCPL; CPL; JOVIAL; MUMPS=M; Nemerle; Miranda; ML=Standard ML=SML; NewtonScript; OpenSCAD; Dhall; Jsonnet; Raku=Perl 6; OpenCL; Pure Data=Pd; SuperCollider; ChucK; Csound; Sonic Pi; ZIL; TADS; UnrealScript; RenPy=Ren'Py; GML=GameMaker Language; JASS; NQC; RobotC; Cython; Emacs Lisp=Elisp; Vimscript=VimL; AutoLISP; Zsh; Ksh; D=Dlang; B
no: English=French=Spanish=Icelandic>A language, but not for computers!;Minecraft=Roblox>That's a game!;Word=Excel=Windows>A program, not a programming language!;HTML=CSS=XML=Markdown=JSON>That describes a page or data. A programming language gives the computer orders!`);
  Q('e-money', 'mix', 'Name a currency (a kind of money)', `
1: Dollar=US dollar=Buck=USD=Canadian dollar=Australian dollar=American dollar; Euro=EUR; Pound=Pound sterling=British pound=Quid=GBP=Sterling; Yen=Japanese yen
2: Króna=Krona=Icelandic króna=Kronur=Krónur=ISK; Peso=Mexican peso; Rupee=Indian rupee; Franc=Swiss franc; Bitcoin; Ruble=Rouble; Yuan=Renminbi; Krone=Kroner=Danish krone=Norwegian krone; Swedish krona
3: Won; Dinar; Rand; Real; Lira=Turkish lira; Dirham; Shekel; Baht; Zloty=Złoty; Riyal=Rial; Cent=Penny=Pence; Ethereum=Ether; Dogecoin=Doge; Mark=Deutsche Mark=Deutschmark; Peseta; Drachma; Guilder; Shilling
4: Forint; Koruna; Leu=Lei; Lev; Hryvnia; Tenge; Lari; Dram; Manat; Som; Somoni; Tugrik=Tögrög; Dong; Kip; Riel; Kyat; Ringgit; Rupiah; Taka; Ngultrum; Rufiyaa; Afghani; Pataca; Kina; Vatu; Tala; Paʻanga=Paanga; Birr; Nakfa; Cedi; Naira; Dalasi; Leone; Kwacha; Kwanza; Metical; Pula; Lilangeni; Loti; Ariary; Ouguiya; Dobra; Escudo; CFA franc; Bolívar=Bolivar; Sol=Nuevo sol; Boliviano; Guaraní=Guarani; Quetzal; Lempira; Córdoba=Cordoba; Colón=Colon; Balboa; Gourde; Florin; Lek; Denar; Kuna; Tolar; Markka; Punt; Schilling; Lats; Litas; Kroon; Ducat; Doubloon; Denarius; Sestertius; Thaler; Groat; Farthing; Guinea; Crown; Sovereign; Sou; Livre; Écu=Ecu; Pfennig; Kopek=Kopeck; Öre=Ore; Eyrir=Aurar; Ríkisdalur=Rigsdaler=Riksdaler; Sen; Paisa=Paise; Satoshi; Litecoin; Monero; Ripple=XRP; Solana; Tether; Cardano; Polkadot; Stellar; Bitcoin Cash; Zaire; Inti; Austral; Cruzeiro; Cruzado; Sucre; Tael; Ryō=Ryo; Cowrie; Wampum; Talent; Obol; Stater; Solidus; Aureus; Bezant; Maravedí=Maravedi; Piastre; Akçe=Akce; Kuruş=Kurus; Qirsh; Fils; Halala; Baisa; Pya; Satang; Hào=Hao; Xu; Jiao; Fen; Chon; Jeon; Avo; Toea; Seniti; Butut; Kobo; Pesewa; Tambala; Ngwee; Thebe; Lisente; Santim; Centavo; Céntimo=Centimo; Centime; Stotinka; Bani; Qindarka; Lipa; Fillér=Filler; Haléř=Haler; Grosz; Kopiyka; Tiyin; Tetri; Luma; Qəpik=Qepik; Tyiyn; Diram; Möngö=Mongo; Dime; Nickel; Quarter
no: Money=Cash=Gold=Silver=Coin=Banknote=Note=Bill>Which money? Give it a name!;Visa=Mastercard=PayPal>A way to pay, not a currency!;Robux=V-Bucks=VBucks=Gil=Simoleon=Zeni=Poké Dollar=Pokedollar=Bottle caps=Septim>Game money! It only works inside the game.;Galleon=Sickle=Knut>Wizard money! A Muggle one, please.`);
  Q('e-painter', 'art', 'Name a famous painter', `
1: Picasso=Pablo Picasso; Van Gogh=Vincent van Gogh=Vincent; Da Vinci=Leonardo da Vinci=Leonardo; Monet=Claude Monet
2: Michelangelo; Rembrandt; Dalí=Dali=Salvador Dali; Frida Kahlo=Kahlo=Frida; Andy Warhol=Warhol; Banksy; Bob Ross
3: Matisse=Henri Matisse; Renoir; Cézanne=Cezanne; Vermeer=Johannes Vermeer; Raphael; Munch=Edvard Munch; Klimt=Gustav Klimt; Pollock=Jackson Pollock; Kandinsky; Magritte=René Magritte; Goya; Botticelli; Turner=J. M. W. Turner; Degas; Manet; Gauguin; Caravaggio; Mondrian; Hockney=David Hockney; Basquiat=Jean-Michel Basquiat; Rothko; Georgia O'Keeffe=O'Keeffe=OKeeffe; Kjarval=Jóhannes Kjarval=Johannes Kjarval; Erró=Erro
4: Titian; Rubens; El Greco; Velázquez=Velazquez; Bosch=Hieronymus Bosch; Bruegel=Brueghel; Dürer=Durer; Van Eyck=Jan van Eyck; Giotto; Tintoretto; Canaletto; Constable; Gainsborough; Hogarth; Blake=William Blake; Whistler; Sargent; Hopper=Edward Hopper; Rockwell=Norman Rockwell; Lichtenstein=Roy Lichtenstein; Chagall; Miró=Miro; Klee=Paul Klee; Modigliani; Seurat; Pissarro; Sisley; Toulouse-Lautrec; Rousseau=Henri Rousseau; Delacroix; Courbet; Ingres; David=Jacques-Louis David; Géricault=Gericault; Millet; Corot; Watteau; Fragonard; Poussin; Hals=Frans Hals; Holbein; Cranach; Friedrich=Caspar David Friedrich; Schiele=Egon Schiele; Kokoschka; Kirchner; Malevich; Repin; Aivazovsky; Hokusai; Hiroshige; Kusama=Yayoi Kusama; Murakami=Takashi Murakami; Rivera=Diego Rivera; Botero; Bacon=Francis Bacon; Freud=Lucian Freud; Lowry=L. S. Lowry; Hirst=Damien Hirst; Richter=Gerhard Richter; De Kooning=Willem de Kooning; Jasper Johns; Rauschenberg; Haring=Keith Haring; Cassatt=Mary Cassatt; Morisot=Berthe Morisot; Artemisia Gentileschi=Gentileschi; Tamara de Lempicka=Lempicka; Hilma af Klint=af Klint; Bridget Riley; Paula Rego; Jenny Saville; Braque; Léger=Leger; Duchamp; Ernst=Max Ernst; De Chirico; Escher=M. C. Escher; Mucha=Alphonse Mucha; Rossetti; Millais; Waterhouse; Burne-Jones; Zorn=Anders Zorn; Larsson=Carl Larsson; Krøyer=Kroyer; Hammershøi=Hammershoi; Gallen-Kallela; Ásgrímur Jónsson=Asgrimur Jonsson; Þórarinn B. Þorláksson=Thorarinn B. Thorlaksson; Nína Tryggvadóttir=Nina Tryggvadottir; Louisa Matthíasdóttir=Louisa Matthiasdottir; Svavar Guðnason=Svavar Gudnason; Gunnlaugur Scheving; Júlíana Sveinsdóttir=Juliana Sveinsdottir; Jón Stefánsson=Jon Stefansson; Karl Kvaran; Tolli; Georg Guðni=Georg Gudni; Eggert Pétursson=Eggert Petursson; Ragnar Kjartansson; Fra Angelico; Masaccio; Mantegna; Bellini; Giorgione; Veronese; Correggio; Tiepolo; Piero della Francesca; Uccello; Lippi; Ghirlandaio; Perugino; Zurbarán=Zurbaran; Murillo; Sorolla; Tàpies=Tapies; Soutine; Derain; Vlaminck; Bonnard; Vuillard; Signac; Caillebotte; Bazille; Boudin; Redon; Moreau; Böcklin=Bocklin; Franz Marc=Marc; Macke; Nolde; Beckmann; Dix=Otto Dix; Grosz; Kiefer=Anselm Kiefer; Baselitz; Twombly=Cy Twombly; Newman=Barnett Newman; Still=Clyfford Still; Kline=Franz Kline; Frankenthaler; Mitchell=Joan Mitchell; Krasner=Lee Krasner; Wyeth=Andrew Wyeth; Homer=Winslow Homer; Eakins; Church=Frederic Church; Bierstadt; Cole=Thomas Cole; Grant Wood; Benton; Tom Thomson; Emily Carr; Nolan=Sidney Nolan; Amrita Sher-Gil; Raja Ravi Varma; Zhang Daqian; Qi Baishi; Xu Beihong; Sesshū=Sesshu; Utamaro; Yoshitomo Nara; Kehinde Wiley; Amy Sherald; Kerry James Marshall; Peter Doig; Marlene Dumas; Luc Tuymans; Stubbs=George Stubbs; Landseer; Reynolds=Joshua Reynolds; Lawrence; Raeburn; Stanley Spencer; Paul Nash; Ben Nicholson; Vanessa Bell; Gwen John; Augustus John; Sickert; Lely; Van Dyck; Steen=Jan Steen; De Hooch; Ruisdael; Avercamp; Cuyp; Appel=Karel Appel; Jorn=Asger Jorn; Vasarely; Albers=Josef Albers; Feininger; Schwitters; Arp; Picabia; Delaunay=Robert Delaunay=Sonia Delaunay; Kupka; Chardin; Boucher; Claude Lorrain=Lorrain; La Tour=Georges de La Tour; Vigée Le Brun=Vigee Le Brun; Rosa Bonheur=Bonheur; Suzanne Valadon=Valadon; Utrillo; Dufy; Rouault; Balthus; Tanguy; Delvaux; Dorothea Tanning; Leonora Carrington; Remedios Varo; Siqueiros; Orozco; Tamayo; Lam=Wifredo Lam; Tarsila do Amaral=Tarsila; Portinari; Torres-García=Torres Garcia; Xul Solar; Guayasamín=Guayasamin
no: Mona Lisa=Starry Night=The Scream>That's a painting. Who painted it?;Donatello>A sculptor (and a Ninja Turtle), not a painter!;Rodin=Auguste Rodin>A sculptor, not a painter!;Claude>Which Claude? Monet, or Lorrain?`);
  Q('e-fairytale', 'books', 'Name a classic fairy tale', `
1: Cinderella; Snow White=Snow White and the Seven Dwarfs; Little Red Riding Hood=Red Riding Hood=Red cap; Sleeping Beauty; Hansel and Gretel
2: Rapunzel; Beauty and the Beast; The Three Little Pigs=Three Little Pigs=3 little pigs; Goldilocks=Goldilocks and the Three Bears=The Three Bears=Three Bears=Goldilocks and the 3 bears; Jack and the Beanstalk=Jack and beanstalk; The Little Mermaid=Little Mermaid; The Ugly Duckling=Ugly Duckling; Pinocchio; Aladdin; Puss in Boots; The Frog Prince=Frog Prince=The Frog King=The Princess and the Frog
3: Rumpelstiltskin; The Snow Queen=Snow Queen; The Princess and the Pea=Princess and the Pea; The Emperor's New Clothes=Emperor's New Clothes; Thumbelina; The Gingerbread Man=Gingerbread Man; Tom Thumb; The Pied Piper=Pied Piper of Hamelin=Pied Piper; Bluebeard; The Little Match Girl=Little Match Girl; Ali Baba=Ali Baba and the Forty Thieves; The Three Billy Goats Gruff=Three Billy Goats Gruff=Billy Goats Gruff; The Elves and the Shoemaker=Elves and the Shoemaker; The Tortoise and the Hare=Tortoise and the Hare; The Boy Who Cried Wolf=Boy Who Cried Wolf; Peter Pan; Alice in Wonderland
4: The Bremen Town Musicians=Bremen Town Musicians=Town Musicians of Bremen; The Twelve Dancing Princesses=Twelve Dancing Princesses; The Goose Girl=Goose Girl; Snow-White and Rose-Red=Snow White and Rose Red; The Six Swans=Six Swans; The Wild Swans=Wild Swans; The Steadfast Tin Soldier=Tin Soldier=Brave Tin Soldier; The Red Shoes=Red Shoes; The Nightingale=Nightingale; The Tinderbox=Tinderbox; The Wolf and the Seven Young Goats=Wolf and the Seven Kids=Wolf and the Seven Little Goats; The Fisherman and His Wife=Fisherman and His Wife; Mother Holle=Frau Holle; The Golden Goose=Golden Goose; The Juniper Tree=Juniper Tree; Hans in Luck=Hans im Glück; The Brave Little Tailor=Brave Little Tailor=Valiant Little Tailor; King Thrushbeard; Iron John=Iron Hans; The Seven Ravens=Seven Ravens; Donkeyskin; Diamonds and Toads; Hop-o'-My-Thumb=Hop o' My Thumb; Riquet with the Tuft; The Little Red Hen=Little Red Hen; Chicken Little=Chicken Licken=Henny Penny; Stone Soup; The Magic Porridge Pot=Sweet Porridge; Jack the Giant Killer; Dick Whittington=Dick Whittington and His Cat; East of the Sun and West of the Moon; The Firebird=Firebird; Baba Yaga=Vasilisa the Beautiful; The Snow Maiden=Snegurochka; Sinbad=Sinbad the Sailor; The Happy Prince=Happy Prince; The Selfish Giant=Selfish Giant; The Nutcracker=Nutcracker; The Velveteen Rabbit=Velveteen Rabbit; The Shepherdess and the Chimney Sweep; The Little Fir Tree=Fir Tree; The Swineherd=Swineherd; Ole Lukøje=Ole Lukoie; Búkolla=Bukolla; Gilitrutt; Hlini kóngsson=Hlini kongsson=Hlini; Fóa feykirófa=Foa feykirofa; Sagan af Dimmalimm=Dimmalimm; Grámann=Gramann; Kiðhús=Kidhus; Momotaro=Momotarō; The Crane Wife=Crane Wife; Urashima Taro; The Tongue-Cut Sparrow; Mulan; Anansi; The Lion and the Mouse=Lion and the Mouse; The Ant and the Grasshopper=Ant and the Grasshopper; The Fox and the Grapes=Fox and the Grapes; The Goose That Laid the Golden Eggs=Goose That Laid the Golden Eggs=The Goose and the Golden Egg; The Town Mouse and the Country Mouse=Town Mouse and Country Mouse; The Enormous Turnip=Gigantic Turnip=The Turnip; The Three Wishes=Three Wishes; The Twelve Months=Twelve Months; The Frog Princess=Frog Princess; The Light Princess; The Golden Bird=Golden Bird; The White Snake; The Singing, Soaring Lark; Cap-o'-Rushes; Tattercoats; Molly Whuppie; Childe Rowland; Tam Lin; Kate Crackernuts; The Three Sillies; Mr Fox; Lazy Jack; The Three Spinners; Clever Hans; Clever Gretel; The Star Money=Star Talers; Jorinde and Joringel; Brother and Sister=Little Brother and Little Sister; Fitcher's Bird; The Robber Bridegroom; Allerleirauh=All-Kinds-of-Fur; One-Eye, Two-Eyes, and Three-Eyes; The Water of Life; The Devil with the Three Golden Hairs; Godfather Death; The Girl Without Hands; Faithful John; The Twelve Brothers; Thumbling; The Princess on the Glass Hill; The Three Princesses of Whiteland; Why the Sea Is Salt; The Master Maid; Soria Moria Castle; Askeladden=Ash Lad; Peer Gynt; The Blue Bird; The White Cat; Finette Cendron; The Yellow Dwarf; Peter and the Wolf
no: Shrek=Frozen=Tangled=Moana>That's a film! Which old tale?;Harry Potter>Too new (and too long) for a fairy tale!`);
  Q('e-shakespeare', 'books', 'Name a play by William Shakespeare', `
1: Romeo and Juliet=Romeo Juliet=Romeo; Hamlet; Macbeth=Scottish play
2: A Midsummer Night's Dream=Midsummer Night's Dream; Othello; King Lear; The Tempest=Tempest; Julius Caesar
3: Much Ado About Nothing; Twelfth Night; The Merchant of Venice=Merchant of Venice; The Taming of the Shrew=Taming of the Shrew; As You Like It; Richard III=Richard the Third=Richard 3; Henry V=Henry the Fifth=Henry 5; Antony and Cleopatra
4: The Comedy of Errors=Comedy of Errors; The Winter's Tale=Winter's Tale; Measure for Measure; All's Well That Ends Well=Alls Well That Ends Well; Love's Labour's Lost=Loves Labours Lost=Love's Labor's Lost; The Merry Wives of Windsor=Merry Wives of Windsor; The Two Gentlemen of Verona=Two Gentlemen of Verona; Troilus and Cressida; Coriolanus; Titus Andronicus; Timon of Athens; Cymbeline; Pericles=Pericles, Prince of Tyre; Richard II=Richard the Second=Richard 2; King John; Henry IV=Henry IV Part 1=Henry IV Part 2=Henry the Fourth=Henry 4; Henry VI=Henry VI Part 1=Henry VI Part 2=Henry VI Part 3=Henry the Sixth=Henry 6; Henry VIII=Henry the Eighth=Henry 8; The Two Noble Kinsmen=Two Noble Kinsmen; Edward III=Edward the Third; Cardenio; Love's Labour's Won; Sir Thomas More
no: Frankenstein=Dracula=Oliver Twist=Pride and Prejudice>A classic, but not by Shakespeare!;West Side Story=The Lion King>Based on Shakespeare, but not by him!`);
  Q('e-myth', 'history', 'Name a mythical creature or monster', `
1: Dragon; Unicorn; Mermaid; Vampire; Werewolf
2: Troll; Fairy; Giant; Zombie; Ghost; Phoenix; Bigfoot=Sasquatch; Loch Ness Monster=Nessie; Yeti=Abominable snowman; Elf=Elves; Goblin; Centaur; Pegasus; Ogre; Cyclops; Wizard; Angel; Devil
3: Kraken; Minotaur; Griffin=Gryphon=Griffon; Medusa=Gorgon; Hydra; Sphinx; Cerberus=Three headed dog; Gnome; Dwarf; Leprechaun; Banshee; Siren; Basilisk; Chimera; Mummy; Witch; Demon; Imp; Pixie; Nymph; Satyr=Faun; Harpy; Genie=Djinn=Jinn; Golem; Gargoyle; Orc; Hobgoblin; Sea serpent; Thunderbird; Chupacabra; Kelpie; Selkie; Valkyrie; Titan; Huldufólk=Huldufolk=Hidden people=Álfar=Alfar; Grýla=Gryla; Jólakötturinn=Jolakotturinn=Yule Cat; Lagarfljótsormurinn=Lagarfljotsormurinn=Lagarfljót Worm=Lagarfljot worm; Skinwalker; Grim Reaper
4: Wyvern; Manticore; Hippogriff; Cockatrice; Leviathan; Behemoth; Simurgh; Fenrir; Jörmungandr=Jormungandr=Midgard Serpent; Sleipnir; Níðhöggr=Nidhogg; Draugr=Draugur; Nøkk=Nykur=Nokken=Nix; Fossegrim; Marbendill; Skoffín=Skoffin; Skuggabaldur; Tilberi; Fjörulalli=Fjorulalli; Hafgufa; Þorgeirsboli=Thorgeirsboli; Skessa=Tröllskessa=Trollskessa; Landvættir=Landvaettir; Fylgja; Mara; Huldra; Nisse=Tomte; Wendigo; Jackalope; Mothman; Jersey Devil; Wampus cat; Mokele-mbembe; Bunyip; Yowie; Drop bear; Taniwha; Kappa; Tengu; Oni; Kitsune; Tanuki; Yokai; Kirin=Qilin; Baku; Nue; Jorōgumo=Jorogumo; Nian; Jiangshi; Naga; Garuda; Rakshasa; Makara; Vetala; Yaksha; Ifrit; Ghoul; Marid; Bahamut; Lamassu; Anzu; Tiamat; Ammit; Bennu; Scylla; Charybdis; Echidna; Typhon; Lamia; Empusa; Stymphalian bird; Nemean lion; Erymanthian boar; Ceryneian hind; Python; Ladon; Argus; Geryon; Talos; Hecatoncheires; Triton; Hippocampus; Ichthyocentaur; Dryad; Naiad; Nereid; Oread; Fury=Erinyes; Graeae; Cacus; Strix=Strigoi; Lares; Lemures; Changeling; Boggart; Brownie; Bogeyman=Boogeyman; Redcap; Will-o'-the-wisp=Will o the wisp; Black Shuck; Barghest; Grim; Cù-sìth=Cu Sith; Cait sith; Púca=Pooka=Puca; Dullahan; Merrow; Each-uisge; Nuckelavee; Bean nighe; Fomorian; Knucker; Lindworm=Lindwurm; Tatzelwurm; Wolpertinger; Krampus; Perchta; Erlking; Lorelei; Rusalka; Vodyanoy; Domovoi; Leshy; Kikimora; Baba Yaga; Zmey=Zmey Gorynych; Koschei; Alkonost; Sirin; Gamayun; Firebird; Vila; Karakoncolos; Kallikantzaros; Vrykolakas; Moroi; Pricolici; Balaur; Tarasque; Peluda; Gargouille; Melusine; Loup-garou; Dahu; Cuco=Coco; Duende; Basajaun; Lamiak; Ojáncanu=Ojancanu; Cuélebre=Cuelebre; Nahual=Nagual; Cipactli; Camazotz; Alux; Curupira; Saci; Boitatá=Boitata; Mapinguari; Pishtaco; La Llorona; El Silbón; Ahuizotl; Amarok; Qalupalik; Akhlut; Adlet; Tupilaq; Ogopogo; Champ; Piasa; Uktena; Horned serpent; Pukwudgie; Mishipeshu; Baykok; Grootslang; Impundulu; Tokoloshe; Adze; Asanbosam; Ninki Nanka; Kongamato; Emela-ntouka; Aswang; Manananggal; Tikbalang; Kapre; Penanggalan; Pontianak; Toyol; Barong; Rangda; Leyak; Bakunawa; Dokkaebi; Gumiho; Haetae; Imoogi; Bulgae; Almas; Mongolian death worm; Menehune; Mo'o; Yara-ma-yha-who; Muldjewangk; Tiddalik; Abaia; Hellhound; Homunculus; Lich; Wraith; Wight; Revenant; Poltergeist; Doppelgänger=Doppelganger; Shapeshifter; Skeleton; Sandman; Tooth Fairy; Easter Bunny; Jack Frost; Gremlin; Kobold; Sprite; Sylph; Undine; Salamander; Merman; Sea monster; Nuggle; Alicorn; Catoblepas; Amphisbaena; Bonnacon; Yale; Questing Beast; Green Man; Wodewose=Woodwose; Blemmyes; Sciapod; Cynocephalus; Ziz; Dybbuk; Shedim
no: Dinosaur=T. rex=T-Rex>Those were real!;Shrek>One of a kind! What kind of creature is he?;Pikachu=Godzilla=King Kong=Gruffalo=Wild Thing=Balrog=Ent=Hobbit=Dementor=Cthulhu=Slender Man=Slenderman=Jabberwock=Jabberwocky>Made up for a story or a film, not an old myth!`);
  Q('e-hat', 'mix', 'Name a kind of hat or headwear', `
1: Cap=Baseball cap; Beanie=Woolly hat=Wooly hat=Bobble hat=Húfa=Hufa=Tuque=Winter hat=Beanie hat; Cowboy hat=Stetson=Ten-gallon hat=Cowboy; Top hat; Helmet=Football helmet=Ski helmet
2: Beret; Crown; Sun hat=Sunhat; Bucket hat; Hood; Santa hat=Christmas hat; Party hat=Birthday hat; Chef's hat=Chef hat=Toque; Witch's hat=Witch hat; Fedora; Bowler=Bowler hat=Derby; Hijab=Headscarf; Turban; Sombrero; Straw hat; Flat cap; Headband; Bandana; Police hat=Police cap
3: Trilby; Panama=Panama hat; Fez=Tarboosh; Bonnet; Balaclava=Lambhúshetta=Lambhushetta=Ski mask; Visor; Tiara; Pirate hat=Tricorn=Tricorne; Wizard hat; Hard hat; Trapper hat=Ushanka=Trapper=Chapka=Russian hat; Snapback; Trucker cap=Trucker hat; Deerstalker; Boater; Pith helmet; Mortarboard=Graduation cap; Sailor hat; Jester hat; Dunce cap; Bearskin; Kippah=Yarmulke=Kippa; Veil=Bridal veil; Swimming cap=Swim cap; Shower cap; Earmuffs
4: Homburg; Pork pie=Pork pie hat; Cloche; Fascinator; Pillbox=Pillbox hat; Bicorne; Shako; Kepi; Busby; Tam o' shanter=Tam; Glengarry; Balmoral; Newsboy cap=Baker boy=Bakerboy; Ascot cap; Coonskin cap; Slouch hat; Akubra; Cork hat; Gaucho hat; Boonie hat=Boonie; Sou'wester=Souwester; Fisherman's cap=Greek fisherman's cap; Breton cap; Garrison cap=Side cap; Peaked cap; Campaign hat; Mitre=Miter; Zucchetto; Biretta; Papal tiara; Wimple; Coif; Hennin; Snood; Chaperon; Capotain=Pilgrim hat; Phrygian cap=Liberty cap; Nightcap; Mob cap; Cocked hat; Opera hat=Gibus; Stovepipe hat=Stovepipe; Conical hat=Rice hat=Nón lá=Non la; Kufi; Taqiyah; Keffiyeh=Kufiya=Shemagh; Ghutra; Niqab; Chador; Burqa; Dupatta; Pagri; Dastar; Gandhi cap; Songkok=Peci; Tubeteika; Papakha; Kalpak; Kolpik; Shtreimel; Spodik; Karakul=Astrakhan hat; Kokoshnik; Budenovka; Chullo; Montera; Cordobés=Cordobes; Barretina; Txapela; Tyrolean hat=Alpine hat; Bollenhut; Dutch cap; Four Winds hat=Sami hat; Skotthúfa=Skotthufa; Spaðafaldur=Spadafaldur; Skautfaldur; Faldur; Kasa; Jingasa; Kabuto; Eboshi; Gat; Salakot; Tengkolok; Gele; Kofia; Tantour; Atef; Nemes; Pschent; Deshret; Hedjet; Diadem; Circlet; Coronet; Laurel wreath=Wreath; War bonnet=Headdress=Feather headdress; Flower crown; Durag=Do-rag; Tichel; Hairnet; Sweatband; Head wrap=Headwrap; Kerchief; Babushka; Mantilla; Fanchon; Aviator hat=Aviator cap=Flying helmet; Space helmet; Bike helmet=Cycle helmet; Riding hat=Riding helmet; Crash helmet; Custodian helmet=Bobby helmet; Fire helmet; Morion; Pickelhaube; Great helm; Bascinet; Sallet; Barbute; Burgonet; Galea; Corinthian helmet; Spangenhelm; Viking helmet; Stahlhelm; Brodie helmet; Kettle hat; Sleep bonnet; Rain hat; Bush hat; Safari hat; Fishing hat; Poker visor=Green eyeshade; Propeller beanie=Propeller hat; Elf hat; Paper hat=Paper crown
no: Shoe=Sock=Glove=Scarf>Wrong end of the body!;Hair=Head>You wear a hat ON that!;Wig=Toupee>That's hair, not a hat!`);
  Q('e-font', 'mix', 'Name a font (typeface)', `
1: Comic Sans=Comic Sans MS; Times New Roman=Times; Arial
2: Calibri; Helvetica; Impact; Courier=Courier New; Verdana
3: Georgia; Roboto; Futura; Garamond; Wingdings; Tahoma; Cambria; Century Gothic; Trebuchet=Trebuchet MS; Open Sans; Lobster; Bodoni; Baskerville; Gill Sans; Franklin Gothic; Palatino; Consolas; Segoe UI=Segoe; San Francisco=SF Pro=SF; Montserrat; Lato; Poppins; Inter; Papyrus
4: Avenir; Proxima Nova; Gotham; Frutiger; Univers; Akzidenz-Grotesk=Akzidenz Grotesk; DIN; Optima; Myriad=Myriad Pro; Minion=Minion Pro; Didot; Caslon; Sabon; Bembo; Rockwell; Clarendon; Cooper Black; Trajan; Copperplate=Copperplate Gothic; Bookman=Bookman Old Style; Century Schoolbook=Century; Book Antiqua; Lucida=Lucida Console=Lucida Sans=Lucida Grande; Candara; Corbel; Constantia; Aptos; Bahnschrift; MS Sans Serif; Fixedsys; Terminal; System; Chicago; Geneva; Monaco; Menlo; New York; Charcoal; Marker Felt; Chalkboard; Chalkduster; Zapfino; Zapf Dingbats=Dingbats; Webdings; Symbol; Brush Script; Curlz=Curlz MT; Jokerman; Kristen ITC=Kristen; Bradley Hand; Mistral; Algerian; Broadway; Stencil; Haettenschweiler; Bauhaus 93=Bauhaus; Blackadder; Old English Text=Old English; Fraktur; Blackletter; Harrington; Ravie; Showcard Gothic; Snap ITC; Tempus Sans; Viner Hand; Vivaldi; Kunstler Script; Edwardian Script; Lucida Handwriting; Segoe Script; Ink Free; Gabriola; Sylfaen; MS Gothic; Meiryo; SimSun; Malgun Gothic; Noto=Noto Sans=Noto Serif; Source Sans=Source Sans Pro=Source Code Pro=Source Serif; Ubuntu; Droid Sans=Droid; Fira Sans=Fira Code=Fira; JetBrains Mono; IBM Plex=IBM Plex Mono=Plex; Inconsolata; Cascadia Code=Cascadia; Space Mono; Space Grotesk; Raleway; Oswald; Nunito; Playfair Display=Playfair; Merriweather; PT Sans=PT Serif; Work Sans; Quicksand; Rubik; Barlow; Karla; Manrope; DM Sans; Outfit; Sora; Lexend; Archivo=Archivo Wide; Bebas Neue=Bebas; Anton; Pacifico; Dancing Script; Great Vibes; Caveat; Indie Flower; Shadows Into Light; Permanent Marker; Amatic=Amatic SC; Comfortaa; Righteous; Fredoka=Fredoka One; Baloo; Bangers; Press Start 2P=Press Start; VT323; Silkscreen; Pixelify Sans; Josefin Sans; Libre Baskerville; Libre Franklin; Crimson=Crimson Text; EB Garamond; Cormorant; Lora; Bitter; Arvo; Zilla Slab; Roboto Slab; Roboto Mono; Roboto Condensed; Atkinson Hyperlegible; OpenDyslexic; Dyslexie; Sans Forgetica; Comic Neue; Comic Mono; Product Sans; Google Sans; Circular; Graphik; Founders Grotesk; Neue Haas Grotesk=Haas Grotesk; Helvetica Neue; Suisse=Suisse Int'l; Söhne=Sohne; GT Walsheim; GT America; Apercu; Brandon Grotesque; Museo; Museo Sans; Gilroy; Eurostile; Microgramma; Bank Gothic; OCR-A=OCR A; OCR-B; Johnston; Transport; Rail Alphabet; Highway Gothic; Clearview; Interstate; Tiresias; Meta; Thesis=TheSans; Scala; Swift; Lexicon; Gulliver; Arnhem; Mrs Eaves; Filosofia; Template Gothic; Tekton; Lithos; Charlemagne; Hobo; Souvenir; Benguiat=ITC Benguiat; Avant Garde=ITC Avant Garde; Kabel; Bauer Bodoni; Walbaum; Fournier; Perpetua; Joanna; Plantin; Ehrhardt; Janson; Jenson; Centaur; Goudy=Goudy Old Style; Cheltenham; News Gothic; Trade Gothic; Bell Gothic; Bell Centennial; Tiempos; Canela; Chronicle; Mercury; Archer; Sentinel; Knockout; Whitney; Ideal Sans; Operator; Decimal; Vitesse; Forza; Tungsten; Obsidian; Surveyor; Landmark; Requiem; Hoefler Text=Hoefler; Baskerville Old Face; Iowan Old Style; Athelas; Charter; Seravek; Superclarendon; Skia; Phosphate; SignPainter; Snell Roundhand; Noteworthy; Party LET; Savoye; Trattatello; American Typewriter; Andale Mono; Apple Chancery; Apple Garamond; Herculanum; Big Caslon; Cochin; Neutraface=Neutra; Gotham Rounded; VAG Rounded=VAG; Arial Black; Arial Narrow; Arial Rounded; Berlin Sans; Bernard MT; Britannic Bold=Britannic; Castellar; Elephant; Engravers MT=Engravers; Eras=Eras ITC; Felix Titling; Footlight; Forte; Freestyle Script; French Script; Gigi; Gloucester; Goudy Stout; High Tower Text; Imprint MT Shadow=Imprint; Informal Roman; Juice ITC; Magneto; Maiandra; Matura; Modern No. 20; Monotype Corsiva=Corsiva; Niagara; Onyx; Palace Script; Parchment; Perpetua Titling; Playbill; Poor Richard; Pristina; Rage Italic; Script MT; Tw Cen MT=Twentieth Century; Vladimir Script; Wide Latin
no: Bold=Italic=Underline>That's a style, not a font!;Word=Google Docs>A program, not a font!`);
  Q('e-desert', 'geo', 'Name a desert', `
1: Sahara=Sahara desert
2: Gobi; Kalahari; Mojave; Atacama; Arabian Desert=Arabian=Arabic desert; Death Valley
3: Namib; Antarctica=Antarctic=Antarctic Desert; Sonoran=Sonora; Great Victoria Desert=Great Victoria=Victoria desert; Thar; Negev; Sinai; Arctic=Arctic Desert; Patagonian Desert=Patagonia=Patagonian; Great Basin; Chihuahuan=Chihuahua; Nubian Desert=Nubian; White Sands
4: Taklamakan=Taklimakan; Karakum; Kyzylkum; Rub' al Khali=Rub al Khali=Empty Quarter; Syrian Desert=Syrian; Libyan Desert=Libyan; Great Sandy Desert=Great Sandy; Simpson Desert=Simpson; Gibson Desert=Gibson; Tanami; Little Sandy Desert=Little Sandy; Sturt Stony Desert=Sturt; Strzelecki; Painted Desert; Black Rock Desert=Black Rock; Colorado Desert; Danakil; Ténéré=Tenere; Dasht-e Kavir=Kavir; Dasht-e Lut=Lut; Nefud=An Nafud; Judaean Desert=Judean Desert=Judean; Wadi Rum; Tabernas; Ordos; Badain Jaran; Tengger; Kumtag; Gurbantünggüt=Gurbantunggut; Ustyurt; Registan; Cholistan; Kharan; Thal; Western Desert; Eastern Desert; Bayuda; Chalbi; Ogaden; Karoo; Richtersveld; Sechura; Monte Desert=Monte; La Guajira=Guajira; Baja California Desert=Baja; Vizcaíno=Vizcaino; Red Desert; Escalante; Yuma Desert=Yuma; Alvord; Carcross Desert=Carcross; Ódáðahraun=Odadahraun; Sprengisandur; Mýrdalssandur=Myrdalssandur; Skeiðarársandur=Skeidararsandur; Dasht-e Margo=Margo; Aralkum; Betpak-Dala; Moyynkum=Muyunkum; Saryesik-Atyrau; Ryn Desert=Ryn; Oleshky Sands=Oleshky; Błędów Desert=Bledow; Accona; Bardenas Reales; Monegros; Deliblato=Deliblatska Peščara; Tirari; Pedirka; White Desert; Lompoul; Erg Chebbi; Erg Chigaga; Grand Erg Oriental; Grand Erg Occidental; Tanezrouft; Djurab; Bodélé=Bodele; Guban; Nyiri; Kaokoveld; Succulent Karoo; Tankwa Karoo; Tatacoa; Jornada del Muerto; Amargosa; Carson Desert; Great Salt Lake Desert; Sevier Desert; Owyhee Desert; McMurdo Dry Valleys=Dry Valleys; Kutch=Rann of Kutch; Wahiba Sands=Sharqiya Sands; Ad-Dahna=Dahna; Ramlat al-Sab'atayn; Hami Desert; Lop Desert=Lop Nur; Qaidam; Hunshandake; Mu Us; Horqin; Tottori Sand Dunes=Tottori
no: Dessert=Desserts>One S too many: that's pudding!;Iceland>Cold and empty in places, but name the desert!;Outback>The Outback holds many deserts. Name one of them!
strip: deserts?$`);
  Q('e-river', 'geo', 'Name a river in Europe', `
1: Thames; Danube; Rhine; Seine
2: Volga; Tiber; Loire; Elbe; Po; Rhône=Rhone; Þjórsá=Thjorsa; Ölfusá=Olfusa
3: Dnieper=Dnipro; Don; Vistula; Oder; Tagus=Tejo=Tajo; Ebro; Douro=Duero; Severn; Shannon; Main; Moselle=Mosel; Arno; Garonne; Meuse=Maas; Vltava=Moldau; Sava; Drava; Tisza=Tisa=Tysa; Mersey; Tyne; Clyde; Liffey; Neva; Hvítá=Hvita; Jökulsá á Fjöllum=Jokulsa a Fjollum=Jökulsá=Jokulsa; Skjálfandafljót=Skjalfandafljot; Lagarfljót=Lagarfljot
4: Ural; Dniester; Pechora; Kama; Oka; Northern Dvina=Dvina; Daugava=Western Dvina; Neman=Nemunas; Bug=Western Bug; Southern Bug; Prut; Siret; Olt; Mureș=Mures=Maros; Morava; Váh=Vah; Inn; Isar; Neckar; Weser; Ems; Spree; Havel; Saale; Lech; Aare; Reuss; Ticino; Adige; Piave; Tagliamento; Isonzo=Soča=Soca; Neretva; Drina; Vardar=Axios; Struma; Maritsa=Evros; Aliakmon; Achelous; Guadalquivir; Guadiana; Júcar=Jucar; Segura; Miño=Minho=Mino; Mondego; Dordogne; Lot; Tarn; Charente; Marne; Oise; Somme; Saône=Saone; Isère=Isere; Durance; Allier; Cher; Vienne; Scheldt=Schelde; IJssel; Waal; Amstel; Trent; Ouse=Great Ouse; Avon; Wye; Dee; Tay; Tweed; Spey; Forth; Humber; Tees; Wear; Aire; Cam; Medway; Exe; Tamar; Usk; Taff; Towy; Bann; Foyle; Lagan; Lee; Barrow; Boyne; Suir; Nore; Blackwater; Corrib; Glomma; Göta älv=Gota alv; Klarälven=Klaralven; Dalälven=Dalalven; Torne=Tornio; Kemijoki=Kemi; Oulujoki; Kymi=Kymijoki; Tana=Teno; Gudenå=Gudena; Narva; Emajõgi=Emajogi; Gauja; Venta; Pregolya; Warta; Narew; San; Dunajec; Hron; Rába=Raba; Mur=Mura; Enns; Salzach; Traun; Kupa; Una; Vrbas; Bosna; Iskar; Timok; Ialomița=Ialomita; Argeș=Arges; Someș=Somes; Kuban; Terek; Mezen; Onega; Svir; Volkhov; Moskva=Moscow River; Desna; Pripyat=Pripet; Berezina; Seversky Donets=Donets; Vyatka; Belaya; Sukhona; Vychegda; Blanda; Héraðsvötn=Heradsvotn; Eyjafjarðará=Eyjafjardara; Laxá=Laxa; Fnjóská=Fnjoska; Jökulsá á Dal=Jokulsa a Dal=Jökulsá á Brú; Skaftá=Skafta; Kúðafljót=Kudafljot; Markarfljót=Markarfljot; Rangá=Ytri-Rangá=Eystri-Rangá=Ranga; Tungnaá=Tungnaa; Sog=Sogið=Sogid; Elliðaár=Ellidaar; Norðurá=Nordura; Grímsá=Grimsa; Krossá=Krossa; Hörgá=Horga; Ätran=Atran; Ume=Umeälven; Lule=Luleälven; Kalix; Pite; Ångermanälven=Angermanalven; Indalsälven=Indalsalven; Ljusnan; Motala ström; Drammenselva; Numedalslågen; Otra; Namsen; Alta=Altaelva; Orkla; Gaula; Vefsna; Skjern; Vuoksi; Kokemäenjoki; Pärnu=Parnu; Lielupe; Šventoji=Sventoji; Neris=Vilia; Łyna=Lyna; Noteć=Notec; Pilica; Nysa=Neisse; Bóbr=Bobr; Ohře=Ohre=Eger; Berounka; Sázava=Sazava; Dyje=Thaya; Nitra; Ipeľ=Ipel; Sió=Sio; Körös=Koros=Criș; Timiș=Timis=Tamiš; Begej=Bega; Ibar; Nišava=Nisava; Morača=Moraca; Bojana=Buna; Drin; Vjosa=Aoös=Aoos; Shkumbin; Seman; Pineios=Peneus; Nestos=Mesta; Arda; Tundzha; Kamchiya; Yantra; Osam; Vit; Ogosta; Lom; Jiu; Bistrița=Bistrita; Moldova; Bârlad=Barlad; Latorica; Uzh; Stryi; Horyn; Sluch; Teteriv; Ros; Sula; Psel; Vorskla; Samara; Inhulets; Mius; Kalmius; Khopyor=Khoper; Medveditsa; Sura; Vetluga; Unzha; Kostroma; Sheksna; Mologa; Tvertsa; Klyazma; Tsna; Moksha; Sviyaga; Chusovaya; Ufa; Vishera; Usa; Izhma; Tsilma; Pinega; Vaga; Varzuga; Ponoy; Tuloma; Kola; Paatsjoki=Pasvik; Neiden; Adour; Aude; Hérault=Herault; Var; Drôme=Drome; Ardèche=Ardeche; Gard=Gardon; Doubs; Ain; Arve; Yonne; Aube; Aisne; Eure; Orne; Vilaine; Sèvre=Sevre; Creuse; Indre; Sarthe; Mayenne; Loir; Rance; Blavet; Odet; Lys=Leie; Sambre; Ourthe; Semois; Sûre=Sauer=Sure; Our; Alzette; Saar=Sarre; Nahe; Lahn; Sieg; Ruhr; Lippe; Wupper; Erft; Ahr; Aller; Leine; Oker; Fulda; Werra; Eder; Diemel; Hunte; Wümme; Oste; Eider; Trave; Warnow; Peene; Uecker; Mulde; Elster=White Elster=Black Elster; Unstrut; Ilm; Regen; Naab; Altmühl=Altmuhl; Iller; Wörnitz; Tauber; Kocher; Jagst; Enz; Nagold; Kinzig; Murg; Wutach; Thur; Limmat; Sihl; Saane=Sarine; Emme; Maggia; Adda; Oglio; Mincio; Tanaro; Dora Baltea; Dora Riparia; Sesia; Trebbia; Taro; Secchia; Panaro; Reno; Brenta; Livenza; Metauro; Tronto; Pescara; Sangro; Volturno; Garigliano; Liri; Aniene; Nera; Ombrone; Serchio; Magra; Sele; Basento; Bradano; Ofanto; Crati; Simeto; Salso; Platani; Belice; Tirso; Flumendosa; Coghinas; Golo; Tavignano; Llobregat; Ter; Segre; Cinca; Gállego=Gallego; Aragón=Aragon; Arga; Jalón=Jalon; Turia; Genil; Guadalete; Tinto; Odiel; Sado; Vouga; Lima=Limia; Cávado=Cavado; Ave; Tâmega=Tamega; Sil; Nalón=Nalon; Sella; Deva; Nervión=Nervion; Bidasoa; Pisuerga; Esla; Tormes; Alberche; Jarama; Henares; Manzanares; Zújar=Zujar; Almanzora
no: Nile=Amazon=Mississippi=Yangtze=Ganges=Congo=Niger=Zambezi=Euphrates=Tigris=Indus=Mekong=Colorado=Hudson=Yukon>A great river, but not in Europe!
strip: ^river;river$`);
  Q('e-range', 'geo', 'Name a mountain range', `
1: Alps=Swiss alps; Himalayas=Himalaya; Rocky Mountains=Rockies; Andes
2: Pyrenees; Appalachians=Appalachian Mountains; Urals=Ural Mountains=Ural; Atlas=Atlas Mountains; Carpathians=Carpathian Mountains; Caucasus; Scottish Highlands=Highlands; Dolomites
3: Sierra Nevada; Apennines; Karakoram; Hindu Kush; Alaska Range; Cascades=Cascade Range; Great Dividing Range; Southern Alps; Balkans=Balkan Mountains; Tatras=Tatra; Pennines; Altai; Tian Shan=Tien Shan; Zagros; Taurus; Drakensberg; Dinaric Alps=Dinarides; Scandinavian Mountains=Scandes=Kjølen=Kjolen; Black Forest; Snowdonia=Eryri; Cairngorms; Grampians; Blue Mountains; Smoky Mountains=Great Smoky Mountains=Smokies; Sierra Madre; Tröllaskagi=Trollaskagi; Esjan=Esja; Bláfjöll=Blafjoll; Kerlingarfjöll=Kerlingarfjoll
4: Pamirs=Pamir; Kunlun; Qinling; Hengduan; Transhimalaya=Gangdise; Pir Panjal; Zanskar; Ladakh Range; Siwaliks=Shivalik; Western Ghats; Eastern Ghats; Aravalli; Vindhya; Satpura; Sulaiman; Alborz=Elburz; Kopet Dag; Pontic Mountains=Pontic; Anti-Lebanon; Lebanon Mountains=Mount Lebanon; Hejaz=Hijaz; Asir; Hajar; Simien; Rwenzori=Mountains of the Moon; Virunga; Ahaggar=Hoggar; Tibesti; Aïr=Air; Rif; Cape Fold=Cape Fold Belt; Cederberg; Magaliesberg; Maloti; Lebombo; Eastern Highlands; Brooks Range; Chugach; Saint Elias=St. Elias; Coast Mountains; Coast Ranges; Olympic Mountains=Olympics; Tetons=Teton Range; Wasatch; Uinta; Sawtooth; Bitterroot; Wind River; Bighorn; Black Hills; Sangre de Cristo; San Juan Mountains=San Juans; Front Range; Ozarks; Ouachita; Adirondacks; Catskills; Green Mountains; White Mountains; Blue Ridge; Alleghenies=Allegheny; Poconos; Berkshires; Laurentians=Laurentian Mountains; Torngat; Long Range; Selkirks=Selkirk; Purcells; Monashees; Columbia Mountains; Mackenzie Mountains; Sierra Madre Occidental; Sierra Madre Oriental; Sierra Madre del Sur; Sierra Maestra; Blue Mountains of Jamaica; Cordillera Blanca; Cordillera Real; Cordillera Central; Cordillera Oriental; Cordillera Occidental; Serra do Mar; Mantiqueira; Guiana Highlands=Pakaraima; Darwin Range=Cordillera Darwin; Transantarctic Mountains=Transantarctic; Ellsworth Mountains=Ellsworth; Sentinel Range; Flinders Ranges=Flinders; MacDonnell Ranges=MacDonnell; Snowy Mountains=Snowies; Australian Alps; Stirling Range; Hamersley; Kaikōura=Kaikoura; Remarkables; Tararua; Ruahine; Owen Stanley; Bismarck Range; Barisan; Annamite=Annamese Cordillera=Truong Son; Cardamom; Arakan=Rakhine Yoma; Tenasserim; Titiwangsa; Crocker Range=Crocker; Japanese Alps=Hida=Kiso=Akaishi; Taebaek; Sikhote-Alin; Stanovoy; Verkhoyansk; Chersky; Kolyma; Sayan; Yablonoi; Khangai; Greater Khingan=Khingan; Changbai; Wuyi; Nanling; Taihang; Dabie; Qilian; Altun=Altyn-Tagh; Alay; Fann; Hissar=Gissar; Zeravshan; Turkestan Range; Kyrgyz Ala-Too; Dzungarian Alatau; Tarbagatai; Byrranga; Khibiny; Timan Ridge; Crimean Mountains; Lesser Caucasus; Greater Caucasus; Pindus; Rhodope=Rhodopes; Rila; Pirin; Šar=Sar Mountains; Prokletije=Accursed Mountains=Albanian Alps; Velebit; Julian Alps; Karawanks; Kamnik Alps; Hohe Tauern=High Tauern; Ötztal Alps=Otztal Alps; Zillertal Alps; Bernese Alps=Bernese Oberland; Pennine Alps; Graian Alps; Cottian Alps; Maritime Alps; Bavarian Alps; Allgäu Alps=Allgau Alps; Jura; Vosges; Massif Central; Cévennes=Cevennes; Ardennes; Eifel; Harz; Ore Mountains=Erzgebirge; Giant Mountains=Krkonoše=Riesengebirge; Sudetes=Sudeten; Bohemian Forest=Šumava; Thuringian Forest; Taunus; Hunsrück; Swabian Jura=Swabian Alb; Beskids; Fatra; Bieszczady; Apuseni; Făgăraș=Fagaras; Retezat; Bucegi; Cantabrian Mountains=Cantabrians; Picos de Europa; Sierra de Guadarrama=Guadarrama; Sierra de Gredos=Gredos; Sierra Morena; Baetic=Betic Cordillera; Serra da Estrela; Serra de Tramuntana=Tramuntana; Apuan Alps; Madonie; Nebrodi; Gennargentu; Cuillin=Cuillins; Mourne Mountains=Mournes; Wicklow Mountains=Wicklow; MacGillycuddy's Reeks; Brecon Beacons=Bannau Brycheiniog; Cambrian Mountains; Cheviots=Cheviot Hills; Jotunheimen; Dovrefjell; Rondane; Lyngen Alps; Sunnmøre Alps; Tindfjöll=Tindfjoll; Dyngjufjöll=Dyngjufjoll; Kverkfjöll=Kverkfjoll; Skarðsheiði=Skardsheidi; Ljósufjöll=Ljosufjoll; Watkins Range=Watkins; Stauning Alps; Ko'olau=Koolau; Waianae; Aleutian Range; Kuskokwim; Wrangell; Talkeetna; Kenai Mountains; Klamath; Siskiyou; Trinity Alps; Santa Lucia; San Gabriel; San Bernardino; Santa Monica Mountains; Panamint; Spring Mountains; Ruby Mountains; Toiyabe; La Sal; Abajo; Henry Mountains; Guadalupe Mountains; Davis Mountains; Chisos; Organ Mountains; Sandia; Jemez; Mogollon; Superstition Mountains=Superstitions; Chiricahua; Santa Catalina; Huachuca; Absaroka; Beartooth; Gallatin; Madison Range; Bridger; Crazy Mountains; Little Belt; Big Belt; Pioneer; Lost River Range; Lemhi; Wallowa; Marble Mountains
no: Everest=Mount Everest=Mont Blanc=Kilimanjaro=K2=Matterhorn=Fuji=Mount Fuji=Etna=Vesuvius=Hekla=Denali=Olympus=Mount Olympus=Ben Nevis=Hvannadalshnúkur=Hvannadalshnukur=Herðubreið=Herdubreid>That's one mountain. Which range?
strip: mountainrange$;mountains?$;range$`);
  Q('e-dino', 'science', 'Name a dinosaur', `
1: T. rex=Tyrannosaurus=Tyrannosaurus rex=T-Rex=Trex; Triceratops; Stegosaurus; Velociraptor=Raptor
2: Brachiosaurus; Diplodocus; Brontosaurus; Spinosaurus; Ankylosaurus; Allosaurus; Iguanodon
3: Apatosaurus; Parasaurolophus; Pachycephalosaurus; Giganotosaurus; Archaeopteryx; Carnotaurus; Dilophosaurus; Compsognathus=Compy; Gallimimus; Deinonychus; Utahraptor; Argentinosaurus; Baryonyx; Megalosaurus; Styracosaurus; Oviraptor; Protoceratops; Therizinosaurus; Titanosaurus=Titanosaur; Maiasaura; Microraptor
4: Albertosaurus; Gorgosaurus; Daspletosaurus; Tarbosaurus; Carcharodontosaurus; Mapusaurus; Acrocanthosaurus; Ceratosaurus; Coelophysis; Herrerasaurus; Eoraptor; Plateosaurus; Massospondylus; Camarasaurus; Mamenchisaurus; Dreadnoughtus; Patagotitan; Supersaurus; Amargasaurus; Saltasaurus; Giraffatitan; Barosaurus; Sauroposeidon; Kentrosaurus; Huayangosaurus; Euoplocephalus; Nodosaurus; Polacanthus; Scelidosaurus; Edmontosaurus; Corythosaurus; Lambeosaurus; Hadrosaurus; Saurolophus; Shantungosaurus; Ouranosaurus; Hypsilophodon; Dryosaurus; Camptosaurus; Tenontosaurus; Leaellynasaura; Psittacosaurus; Pentaceratops; Torosaurus; Centrosaurus; Chasmosaurus; Pachyrhinosaurus; Einiosaurus; Kosmoceratops; Diabloceratops; Stygimoloch; Dracorex; Stegoceras; Ornithomimus; Struthiomimus; Deinocheirus; Troodon; Saurornithoides; Dromaeosaurus; Austroraptor; Dakotaraptor; Pyroraptor; Atrociraptor; Sinosauropteryx; Caudipteryx; Yutyrannus; Dilong; Guanlong; Gigantoraptor; Citipati; Anzu; Mononykus; Alvarezsaurus; Suchomimus; Irritator; Majungasaurus; Abelisaurus; Rajasaurus; Cryolophosaurus; Monolophosaurus; Yangchuanosaurus; Torvosaurus; Neovenator; Megaraptor; Rugops; Masiakasaurus; Nigersaurus; Rebbachisaurus; Shunosaurus; Cetiosaurus; Vulcanodon; Melanorosaurus; Riojasaurus; Lufengosaurus; Anchisaurus; Thecodontosaurus; Heterodontosaurus; Lesothosaurus; Pisanosaurus; Minmi; Muttaburrasaurus; Australovenator; Scipionyx; Europasaurus; Pelecanimimus; Concavenator; Hylaeosaurus; Altispinax; Eotyrannus; Nanotyrannus; Lythronax; Teratophoneus; Zuniceratops; Nothronychus; Falcarius; Beipiaosaurus; Segnosaurus; Erlikosaurus; Alxasaurus; Bambiraptor; Saurornitholestes; Buitreraptor; Unenlagia; Rahonavis; Anchiornis; Epidexipteryx; Yi qi=Yi; Scansoriopteryx; Mei long=Mei; Sinornithosaurus; Zhenyuanlong; Tianyulong; Kulindadromeus; Dryptosaurus; Appalachiosaurus; Bistahieversor; Qianzhousaurus; Alioramus; Zhuchengtyrannus; Proceratosaurus; Stokesosaurus; Tyrannotitan; Eocarcharia; Kelmayisaurus; Shaochilong; Siats; Chilantaisaurus; Fukuiraptor; Murusraptor; Aerosteon; Orkoraptor; Tratayenia; Gualicho; Deltadromeus; Bahariasaurus; Elaphrosaurus; Limusaurus; Noasaurus; Skorpiovenator; Ekrixinatosaurus; Aucasaurus; Pycnonemosaurus; Indosuchus; Ilokelesia; Xenotarsosaurus; Tarascosaurus; Genyodectes; Sinraptor; Metriacanthosaurus; Gasosaurus; Piatnitzkysaurus; Eustreptospondylus; Afrovenator; Dubreuillosaurus; Magnosaurus; Poekilopleuron; Duriavenator; Sciurumimus; Juravenator; Ornitholestes; Coelurus; Tanycolagreus; Nqwebasaurus; Sinocalliopteryx; Huaxiagnathus; Mirischia; Segisaurus; Procompsognathus; Liliensternus; Gojirasaurus; Zupaysaurus; Dracovenator; Sinosaurus; Tawa; Staurikosaurus; Sanjuansaurus; Chindesaurus; Guaibasaurus; Saturnalia; Panphagia; Buriolestes; Efraasia; Sellosaurus; Unaysaurus; Mussaurus; Coloradisaurus; Jingshanosaurus; Yunnanosaurus; Aardonyx; Antetonitrus; Lessemsaurus; Ledumahadi; Isanosaurus; Tazoudasaurus; Barapasaurus; Kotasaurus; Patagosaurus; Omeisaurus; Jobaria; Atlasaurus; Turiasaurus; Losillasaurus; Haplocanthosaurus; Dicraeosaurus; Brachytrachelopan; Bajadasaurus; Suuwassea; Limaysaurus; Demandasaurus; Amphicoelias; Galeamopus; Tornieria; Leinkupal; Kaatedocus; Seismosaurus; Ultrasaurus; Lusotitan; Abydosaurus; Cedarosaurus; Venenosaurus; Sonorasaurus; Astrodon; Pelorosaurus; Euhelopus; Erketu; Qiaowanlong; Phuwiangosaurus; Tangvayosaurus; Andesaurus; Epachthosaurus; Malawisaurus; Rapetosaurus; Nemegtosaurus; Opisthocoelicaudia; Alamosaurus; Futalognkosaurus; Puertasaurus; Notocolossus; Paralititan; Antarctosaurus; Isisaurus; Jainosaurus; Ampelosaurus; Lirainosaurus; Magyarosaurus; Neuquensaurus; Rocasaurus; Bonatitan; Aeolosaurus; Gondwanatitan; Rinconsaurus; Muyelensaurus; Mendozasaurus; Ligabuesaurus; Chubutisaurus; Wintonotitan; Diamantinasaurus; Savannasaurus; Australotitan; Rhoetosaurus; Qantassaurus; Atlascopcosaurus; Fulgurotherium; Kakuru; Ozraptor; Timimus; Serendipaceratops; Koreaceratops; Yinlong; Chaoyangsaurus; Liaoceratops; Archaeoceratops; Auroraceratops; Leptoceratops; Montanoceratops; Udanoceratops; Bagaceratops; Graciliceratops; Turanoceratops; Sinoceratops; Albertaceratops; Wendiceratops; Xenoceratops; Medusaceratops; Nasutoceratops; Avaceratops; Spinops; Coronosaurus; Rubeosaurus; Achelousaurus; Monoclonius; Brachyceratops; Agujaceratops; Utahceratops; Vagaceratops; Anchiceratops; Arrhinoceratops; Regaliceratops; Eotriceratops; Ojoceratops; Nedoceratops; Titanoceratops; Bravoceratops; Coahuilaceratops; Mojoceratops; Judiceratops; Mercuriceratops; Machairoceratops; Yehuecauhceratops; Wuerhosaurus; Tuojiangosaurus; Chungkingosaurus; Gigantspinosaurus; Lexovisaurus; Dacentrurus; Miragaia; Hesperosaurus; Loricatosaurus; Paranthodon; Chialingosaurus; Jiangjunosaurus; Emausaurus; Scutellosaurus; Gargoyleosaurus; Mymoorapelta; Gastonia; Sauropelta; Edmontonia; Panoplosaurus; Borealopelta; Struthiosaurus; Hungarosaurus; Animantarx; Pawpawsaurus; Silvisaurus; Texasetes; Zhejiangosaurus; Antarctopelta; Stegouros; Kunbarrasaurus; Shamosaurus; Gobisaurus; Cedarpelta; Tsagantegia; Talarurus; Pinacosaurus; Saichania; Tarchia; Zaraapelta; Nodocephalosaurus; Ziapelta; Zuul; Scolosaurus; Dyoplosaurus; Anodontosaurus; Oohkotokia; Akainacephalus; Aletopelta; Crichtonsaurus; Jinyunpelta; Liaoningosaurus; Chuanqilong; Agilisaurus; Hexinlusaurus; Othnielia; Othnielosaurus; Nanosaurus; Drinker; Orodromeus; Oryctodromeus; Zephyrosaurus; Parksosaurus; Thescelosaurus; Haya; Jeholosaurus; Changchunsaurus; Gasparinisaura; Anabisetia; Talenkauen; Macrogryphosaurus; Notohypsilophodon; Trinisaura; Morrosaurus; Rhabdodon; Zalmoxes; Mochlodon; Valdosaurus; Dysalotosaurus; Elrhazosaurus; Callovosaurus; Uteodon; Cumnoria; Owenodon; Hippodraco; Theiophytalia; Iguanacolossus; Dakotadon; Lanzhousaurus; Lurdusaurus; Barilium; Hypselospinus; Mantellisaurus; Proa; Jinzhousaurus; Bolong; Altirhinus; Equijubus; Probactrosaurus; Eolambia; Protohadros; Bactrosaurus; Gilmoreosaurus; Telmatosaurus; Tethyshadros; Claosaurus; Lophorhothon; Eotrachodon; Brachylophosaurus; Gryposaurus; Kritosaurus; Prosaurolophus; Kerberosaurus; Wulagasaurus; Acristavus; Probrachylophosaurus; Secernosaurus; Willinakaqe; Anatotitan=Anatosaurus; Trachodon; Ugrunaaluk; Aralosaurus; Jaxartosaurus; Tsintaosaurus; Pararhabdodon; Hypacrosaurus; Olorotitan; Amurosaurus; Charonosaurus; Nipponosaurus; Velafrons; Magnapaulia; Blasisaurus; Arenysaurus; Sahaliyania; Kazaklambia; Angulomastacator; Adelolophus
no: Pterodactyl=Pteranodon=Pterosaur=Quetzalcoatlus>A flying reptile, not a dinosaur!;Mosasaurus=Mosasaur=Plesiosaur=Plesiosaurus=Ichthyosaur=Ichthyosaurus=Elasmosaurus=Liopleurodon>A sea reptile: it swam with them, but it's not a dinosaur!;Mammoth=Sabre-toothed tiger=Sabertooth>Much later: that's an Ice Age mammal!;Dimetrodon>Older than the dinosaurs, and not one of them!;Godzilla=Barney=Yoshi=Rex>A famous one! But what kind?;Megalodon>A giant shark, and it lived long after the dinosaurs!;Indominus rex=Indominus=Indoraptor>Made up for the Jurassic World films!;Crocodile=Alligator=Lizard=Komodo dragon=Turtle>A reptile, but not a dinosaur!`);
  Q('e-boat', 'mix', 'Name a kind of boat or ship', `
1: Sailboat=Sailing boat=Sail boat=Sailing ship; Canoe; Yacht; Ferry; Cruise ship=Cruise liner
2: Kayak; Speedboat=Motorboat=Powerboat; Rowing boat=Rowboat=Árabátur=Arabatur; Submarine; Pirate ship; Fishing boat=Trawler=Togari=Fishing ship; Raft; Lifeboat; Tugboat=Tug; Cargo ship=Container ship=Freighter; Battleship; Aircraft carrier; Viking ship=Longship=Longboat=Viking boat; Jet ski; Dinghy; Gondola
3: Catamaran; Tanker=Oil tanker=Supertanker; Hovercraft; Houseboat; Barge; Paddle steamer=Steamboat=Steamship=Paddleboat; Pedalo=Pedal boat; Icebreaker; Galleon; Destroyer; Frigate; Schooner=Skonnorta; Narrowboat=Canal boat; Punt; Rubber dinghy=Inflatable=Rib; Ark; Liner=Ocean liner; Warship; Airboat; Hydrofoil; Junk; Dragon boat; Coast guard ship=Varðskip=Vardskip; Trimaran; Clipper; Galley
4: Caravel; Carrack; Cog; Knarr=Knörr; Dhow; Sampan; Felucca; Trireme; Bireme; Quinquereme; Brig; Brigantine; Barque=Bark; Barquentine; Sloop; Ketch; Yawl; Cutter=Kútter=Kutter; Corvette; Cruiser; Dreadnought; Ironclad; Monitor; Minesweeper; Gunboat; Torpedo boat; U-boat=U boat; Landing craft; Amphibious assault ship; Hospital ship; Troopship; Man-of-war=Man o' war; Ship of the line; East Indiaman; Privateer; Fireship; Whaler=Whaleboat=Whaling ship; Sealer; Drifter; Seiner=Purse seiner; Longliner; Crabber; Lobster boat; Shrimp boat; Smack; Lugger; Dory; Skiff; Jon boat; Bass boat; Pontoon=Pontoon boat; Bowrider; Cabin cruiser; Runabout; Tender; Launch; Pilot boat; Fireboat; Patrol boat; Research vessel; Survey ship; Cable layer=Cable ship; Dredger; Drillship; Bulk carrier=Bulker; Reefer ship; Ro-ro=Roll-on/roll-off; Car carrier; Livestock carrier; LNG carrier=Gas carrier; Heavy-lift ship; Collier; Coaster; Tramp steamer; Packet boat; Mail boat; Riverboat; Showboat; Water taxi; Water bus=Vaporetto; Cable ferry=Chain ferry; Hydroplane; Ekranoplan; Bathyscaphe; Submersible; Midget submarine; Coracle; Currach; Umiak; Outrigger=Outrigger canoe; Proa; Waka; Pirogue; Dugout=Dugout canoe; Birchbark canoe; Reed boat; Balsa raft; Jangada; Bangka; Vinta; Pinisi; Prau=Perahu; Baghlah; Boum; Sambuk; Xebec; Polacca; Tartane; Caique; Gulet; Trabaccolo; Bragozzo; Sandolo; Wherry; Thames barge=Sailing barge; Keelboat; Flatboat; Bateau; Scow; Hoy; Fluyt=Flute; Pinnace; Jolly boat; Gig; Cockboat; Shallop; Bilander; Hulk; Bomb vessel; Sixareen; Yoal; Faering=Færing; Sexæringur=Sexaeringur; Áttæringur=Attaeringur; Trilla; Skúta=Skuta; Drakkar; Snekkja; Karve; Busse; Byrding; Optimist; Laser; Finn; 470; 49er; Star; Soling; Dragon; Hobie Cat=Hobie; Sunfish; Topper; Mirror; Wayfarer; Flying Dutchman; Ice yacht=Iceboat; Racing shell=Scull=Sculling boat=Eight; Surf ski; Folding kayak; Packraft; Banana boat; Bumper boat; Swan boat; Amphibious vehicle=Duck boat; Zodiac; Motor yacht; Superyacht=Megayacht; Sailing yacht; Tall ship; Windjammer; Full-rigged ship; Square rigger; Steam yacht; Turbine ship; Nuclear submarine; Ballistic missile submarine; Attack submarine; Q-ship; Liberty ship; Victory ship; Blockade runner; Lightship=Lightvessel; Weather ship; Buoy tender; Factory ship
no: Car=Bus=Train=Plane=Bike>That stays on land (or in the air)!;Friendship=Relationship>Ha! One that floats, please.;Surfboard=Paddleboard=SUP=Windsurfer=Kiteboard>A board, not a boat!;Spaceship=Rocket=Airship=Zeppelin=Blimp>That one flies!`);
  Q('e-tool', 'mix', 'Name a tool from a toolbox or workshop', `
1: Hammer; Screwdriver=Philips screwdriver=Phillips screwdriver=Flathead screwdriver; Saw; Wrench=Spanner; Drill=Power drill=Electric drill
2: Pliers; Tape measure=Measuring tape; Axe=Ax; Spirit level=Level=Leveler; Chisel; Sandpaper; File; Knife=Utility knife=Stanley knife=Box cutter; Ladder; Shovel=Spade; Stapler; Hand saw
3: Allen key=Hex key=Allen wrench; Clamp=G-clamp=C-clamp; Vice=Vise; Crowbar=Pry bar; Mallet; Hacksaw; Plane=Hand plane; Wire cutters=Wire cutter=Side cutters; Socket wrench=Ratchet=Socket set; Sledgehammer; Chainsaw; Jigsaw; Sander; Angle grinder=Grinder; Soldering iron; Staple gun; Glue gun=Hot glue gun; Nail gun; Rake; Pickaxe=Pick; Hoe; Wheelbarrow; Paintbrush=Brush; Roller=Paint roller; Scissors; Tweezers; Torch=Flashlight; Duct tape=Tape; Workbench; Anvil
4: Adjustable spanner=Adjustable wrench=Monkey wrench; Pipe wrench=Stillson; Torque wrench; Ring spanner=Box wrench; Needle-nose pliers=Long-nose pliers; Locking pliers=Vise-grips=Mole grips=Mole wrench; Pincers; Tin snips=Snips; Bolt cutters; Wire stripper=Wire strippers; Crimping tool=Crimper; Rivet gun=Riveter; Awl=Bradawl; Punch=Centre punch=Center punch; Nail set; Claw hammer; Ball-peen hammer=Ball pein hammer; Club hammer=Lump hammer; Rubber mallet; Dead blow hammer; Tack hammer; Hatchet; Adze; Froe; Drawknife; Spokeshave; Rasp; Scraper=Cabinet scraper; Putty knife=Filling knife; Trowel; Float; Hawk; Jointer; Router; Lathe; Band saw=Bandsaw; Circular saw; Table saw; Mitre saw=Miter saw=Chop saw; Reciprocating saw=Sawzall; Coping saw; Fretsaw; Tenon saw; Dovetail saw; Bow saw; Rip saw; Crosscut saw; Keyhole saw=Pad saw; Japanese saw=Dozuki=Ryoba; Pole saw; Hole saw; Drill press=Pillar drill; Impact driver; Impact wrench; Hammer drill; Rotary tool=Dremel; Heat gun; Blowtorch=Blow torch; Welder=Welding torch; Multimeter; Voltage tester; Stud finder; Laser level; Plumb bob=Plumb line; Chalk line; Square=Set square=Try square=Carpenter's square; Combination square; Speed square; Bevel=Sliding bevel; Protractor; Calipers=Caliper=Vernier caliper; Micrometer; Feeler gauge; Ruler=Steel rule; Marking gauge; Scriber; Compass; Dividers; Mitre box=Miter box; Sawhorse; Bench vice; Pipe cutter; Tube bender=Pipe bender; Plunger; Drain snake=Auger; Basin wrench; Caulking gun=Sealant gun=Mastic gun; Grease gun; Oil can; Funnel; Jack; Axle stand=Jack stand; Tyre lever=Tire iron; Wheel brace=Lug wrench; Spark plug socket; Tap and die=Tap=Die; Reamer; Countersink; Drill bit=Bit; Spade bit; Forstner bit; Auger bit; Brace=Brace and bit; Gimlet; Hand drill=Eggbeater drill; Pin vise; Bench grinder; Whetstone=Sharpening stone=Oilstone; Honing guide; Strop; Wire brush; Steel wool; Sanding block; Belt sander; Orbital sander; Planer=Thicknesser; Biscuit joiner; Pocket hole jig=Jig; Bar clamp=Sash clamp; Spring clamp; Pipe clamp; Hose clamp=Jubilee clip; Ratchet strap; Winch; Come-along; Block and tackle; Pulley; Hoist; Wedge; Shim; Splitting maul=Maul; Billhook; Machete; Scythe; Sickle; Pruning shears=Secateurs=Pruners; Loppers; Hedge trimmer=Hedge shears=Shears; Garden fork=Pitchfork; Dibber; Edger; Lawnmower; Strimmer=Weed whacker; Leaf blower; Post hole digger; Tamper; Mattock; Digging bar; Bolster; Cold chisel; Brick hammer; Pointing trowel; Tile cutter; Tile nippers; Grout float; Glass cutter; Paint scraper; Wallpaper steamer; Pasting brush; Seam roller; Pencil=Carpenter's pencil; Inspection mirror; Pick-up tool; O-ring pick; Circlip pliers; Screw extractor; Nut splitter; Puller=Gear puller; Arbor press; Hydraulic press; Compressor=Air compressor; Shop vac=Vacuum; Extension lead=Extension cord; Work light
no: Fork=Spoon=Pan>That's from the kitchen!;Phone=Computer>Handy, but not in the toolbox!;Nail=Screw=Bolt=Nut=Washer=Rivet>That gets fixed in place. Name the tool that does the fixing!;Toolbox=Tool box>That's where the tools live. Name one inside!`);

  Q('e-fruit', 'food', 'Name a fruit', `
1: Apple=Green apple=Red apple=Granny Smith; Banana; Orange; Strawberry; Grape; Pear
2: Pineapple; Watermelon; Mango; Peach; Cherry; Lemon; Kiwi=Kiwifruit; Blueberry; Raspberry; Plum; Melon; Lime; Coconut; Blood orange; Pumpkin; Cucumber
3: Apricot; Papaya=Pawpaw; Pomegranate; Fig; Avocado; Grapefruit; Passion fruit=Passionfruit; Nectarine; Tangerine; Mandarin; Clementine; Satsuma; Blackberry; Cantaloupe; Honeydew melon=Honeydew; Lychee=Litchi; Guava; Dragon fruit=Dragonfruit=Pitaya; Cranberry; Date; Persimmon=Sharon fruit=Kaki; Pomelo; Blackcurrant; Redcurrant; Gooseberry; Plantain; Mulberry; Elderberry; Currant=Currants; Raisin=Raisins; Prune=Prunes; Acai
4: Rambutan; Durian; Jackfruit=Jack fruit; Starfruit=Star fruit=Carambola; Mangosteen; Kumquat; Quince; Loquat; Soursop=Graviola; Custard apple=Cherimoya=Sugar apple; Tamarind; Longan; Breadfruit; Ackee; Feijoa; Cape gooseberry=Physalis=Goldenberry; Jujube=Chinese date; Medlar; Damson; Greengage; Mirabelle; Sapodilla; Salak=Snake fruit; Acerola; Kiwano=Horned melon; Prickly pear=Cactus fruit; Sea buckthorn; Yuzu; Bergamot; Crab apple; Bilberry; Boysenberry; Loganberry; Tayberry; Cloudberry; Lingonberry; Ugli fruit; Citron; Santol; Langsat; Noni; Miracle fruit; Jabuticaba; Cupuaçu=Cupuacu; Pitanga=Surinam cherry; Rose apple=Wax apple; Tomato; Olive; Pepino; Cashew apple; Marula; Nashi pear=Asian pear; Plumcot=Pluot; Tangelo; Dewberry; Huckleberry; Barberry; Rowan berry=Rowanberry; Sloe; Hawthorn berry=Haw
no: Carrot=Potato=Broccoli=Onion=Cabbage=Lettuce>That's a vegetable!; Almond=Peanut=Walnut=Cashew>That's a nut, not a fruit!; Bread=Cake=Pie=Jam>Made with fruit, but not a fruit!`);
  Q('e-veg', 'food', 'Name a vegetable', `
1: Carrot=Baby carrots; Potato; Broccoli; Tomato=Cherry tomato; Onion=Red onion; Cucumber=Pickle=Pickles; Pea=Green peas
2: Cabbage; Lettuce; Spinach; Cauliflower; Corn=Sweetcorn=Maize; Pepper=Bell pepper=Capsicum=Red pepper=Red bell pepper=Paprika; Garlic; Celery; Mushroom; Beetroot=Beet; Pumpkin; Courgette=Zucchini; Aubergine=Eggplant; Sweet potato; Leek; Radish; Green beans=French beans=Runner beans=Beans; Asparagus; Turnip; Parsnip
3: Brussels sprouts=Sprouts=Brussel sprouts; Kale; Swede=Rutabaga; Spring onion=Scallion=Green onion; Artichoke; Squash=Butternut squash=Butternut; Fennel; Chard=Swiss chard; Rocket=Arugula; Watercress=Cress; Kohlrabi; Okra=Ladies' fingers=Lady's fingers; Bok choy=Pak choi; Chilli=Chili=Chili pepper=Jalapeno; Shallot; Yam; Cassava=Manioc=Yuca; Edamame; Mangetout=Snow peas=Sugar snap peas=Sugar snaps; Red cabbage; Broad beans=Fava beans; Marrow; Iceberg lettuce=Iceberg; Romaine=Cos lettuce; Chickpeas=Chickpea; Chickpeas=Chickpea
4: Celeriac=Celery root; Salsify; Jerusalem artichoke=Sunchoke; Daikon=Mooli; Endive=Chicory; Radicchio; Romanesco; Collard greens=Collards; Samphire; Taro; Lotus root; Bamboo shoots=Bamboo shoot; Water chestnut; Sea kale; Napa cabbage=Chinese cabbage; Turnip greens; Mizuna; Fiddlehead=Fiddleheads; Nopal=Cactus paddle; Chayote=Choko; Bitter melon=Bitter gourd; Burdock=Gobo; Ramps=Wild garlic; Purslane; Sorrel; Mustard greens; Broccolini; Cavolo nero=Black cabbage=Tuscan kale; Rapini=Broccoli rabe; Rhubarb; Horseradish; Scorzonera; Skirret; Oca; Ulluco; Jicama=Yam bean; Tomatillo; Cardoon; Chinese broccoli=Gai lan; Tatsoi; Komatsuna; Lamb's lettuce=Mâche=Mache; Pea shoots; Cucamelon
no: Apple=Banana=Orange=Strawberry=Grape>That's a fruit!; Rice=Wheat=Bread=Pasta=Oats>A grain, not a vegetable!; Ketchup=Chips=Fries=Crisps>Made from vegetables, but not a vegetable itself!`);
  Q('e-drink', 'food', 'Name a drink (without alcohol)', `
1: Water=Vatn; Juice=Fruit juice=Safi; Milk=Mjólk=Mjolk; Coke=Cola=Coca-Cola=Coke Zero=Diet Coke=Coca-Cola Zero; Tea=Black tea; Coffee=Kaffi
2: Orange juice=OJ; Apple juice; Lemonade; Hot chocolate=Cocoa=Hot cocoa=Kakó=Kako; Smoothie; Fanta; Sprite; Pepsi=Pepsi Max=Pepsi Zero=Diet Pepsi; Milkshake; Soda=Pop=Soft drink=Fizzy drink=Fizzy pop; Sparkling water=Soda water=Fizzy water=Mineral water; Squash=Cordial; Iced tea=Lipton; 7 Up; Mocktail=Virgin mojito; Orange soda
3: Energy drink=Red Bull=Monster=Nocco=Prime=Celsius; Latte; Cappuccino; Espresso; Americano; Green tea; Herbal tea; Ginger ale; Root beer; Tonic water; Ginger beer; Chocolate milk=Kókómjólk=Kokomjolk; Coconut water; Cranberry juice; Grape juice; Tomato juice; Pineapple juice; Mango juice; Punch=Fruit punch; Slush=Slushie=Slushy; Bubble tea=Boba=Boba tea; Iced coffee; Mocha; Flat white; Kombucha; Almond milk; Oat milk; Soy milk=Soya milk; Kristall; Toppur; Lemon juice
4: Ayran; Lassi; Horchata; Kefir; Kvass; Malta; Mate=Yerba mate; Chai=Masala chai; Matcha; Rooibos; Oolong; Earl Grey; Peppermint tea; Chamomile tea=Camomile tea; Hibiscus tea; Sweet tea; Arnold Palmer; Shirley Temple; Tamarind juice; Sugarcane juice; Barley water; Sarsaparilla; Cream soda; Dr Pepper; Mountain Dew; Irn-Bru; Ribena; Vimto; Capri-Sun=Capri Sun; Lucozade; Gatorade=Sports drink; Powerade; Appletiser; Appelsín=Appelsin=Egils Appelsín; Malt; Eggnog; Lemon water; Cucumber water; Aloe vera juice; Prune juice; Beetroot juice; Carrot juice; Nettle tea; Rosehip tea; Barley tea; Yuzu tea; Pomegranate juice; Orange squash; Elderflower cordial
no: Beer=Wine=Vodka=Whisky=Whiskey=Champagne=Cider=Cocktail=Rum=Gin=Tequila=Prosecco>No alcohol in this one, please!; Soup=Ice cream=Jelly>That's food, not a drink!`);
  Q('e-candy', 'food', 'Name a sweet or a candy', `
1: Chocolate=Súkkulaði=Sukkulaði=Chocolate bar=Milk chocolate=White chocolate=Dark chocolate; Lollipop=Lolly=Sucker; Gummy bears=Gummy bear=Haribo=Gummies=Trolli; Skittles; Jelly beans=Jelly bean; M&M's=MMs; Chewing gum=Gum=Bubble gum=Bubblegum=Hubba Bubba
2: Snickers; Twix; Kit Kat=KitKat; Mars=Mars bar; Bounty; Milky Way; Toblerone; Kinder=Kinder egg=Kinder Bueno=Kinder Surprise; Smarties; Starburst; Sour Patch Kids; Candy cane; Cotton candy=Candy floss; Toffee; Fudge; Liquorice=Licorice=Lakkrís=Lakkris; Marshmallow; Caramel; Mints=Mint=Peppermint=Polo; Gummy worms=Sour worms; Djúpur; Nóa Kropp; Hard candy=Boiled sweets; Sour candy=Sour sweets
3: Reese's=Reese's Peanut Butter Cups=Peanut butter cups; Hershey's=Hershey's Kisses=Hershey=Hershey bar; Milka; Dairy Milk=Cadbury=Cadbury Dairy Milk; Lindt; Ferrero Rocher=Ferrero; Maltesers; Revels; Wine gums=Wine gum; Fruit pastilles=Fruit gums; Jelly babies; Pez; Nerds; Twizzlers; Swedish fish; Sherbet lemon=Sherbet lemons=Sherbet; Rolo; Aero; Crunchie; Flake; Wispa; Milkybar; Lion bar=Lion; Daim; Marabou; Gobstopper=Everlasting gobstopper; Chupa Chups; Jolly Rancher; Werther's Original=Werthers; Butterscotch; Nougat; Turkish delight; Marzipan; Candy corn; Tic Tac=Tic Tacs; Mentos; Butterfinger; Three Musketeers=3 Musketeers; Almond Joy; Life Savers; Peeps; Gumball=Gumballs; Dumle; Tyrkisk Peber=Tyrkisk pepper; Crunch=Nestle Crunch; Galaxy=Galaxy chocolate
4: Pop Rocks; Jawbreaker; Gumdrops=Gumdrop; Liquorice allsorts=Licorice allsorts=Allsorts; Rock candy=Seaside rock; Peanut brittle=Brittle; Halva=Halwa; Bonbon=Bon bon; Truffle=Chocolate truffle; Praline; Laffy Taffy=Taffy; Salt water taffy=Saltwater taffy; Dip dab=Sherbet dip dab; Fisherman's Friend; Cola bottles=Fizzy cola bottles; Fruit salad chews=Fruit salad; Blackjack=Black jacks; Parma violets=Parma violet; Love hearts; Refreshers; Starmix=Haribo Starmix; Tangfastics; Warheads; Airheads; Fun Dip; Ring Pop; Creme Egg=Cadbury Creme Egg; Mini Eggs; Curly Wurly; Tablet; Edinburgh rock; Humbugs=Humbug; Mint imperials; Rhubarb and custard; Pear drops; Aniseed balls=Aniseed ball; Draumur; Þristur=Thristur; Hraun; Ópal=Opal; Prins Póló=Prins Polo
no: Cake=Biscuit=Cookie=Ice cream=Crisps>Sweet or tasty, but not a candy!; Sugar>That's what sweets are made of, not a sweet!`);
  Q('e-dessert', 'food', 'Name a dessert (a sweet pudding after a meal)', `
1: Ice cream=Vanilla ice cream=Chocolate ice cream; Cake=Birthday cake=Sponge cake; Pie=Apple pie=Cherry pie; Cheesecake=Strawberry cheesecake; Brownie=Chocolate brownie; Pudding=Chocolate pudding
2: Chocolate cake=Chocolate lava cake; Cupcake; Cookie=Cookies=Chocolate chip cookies; Tiramisu; Crème brûlée=Creme brulee; Pancakes=Pancake=Pönnukökur=Ponnukokur; Waffles=Waffle=Vöfflur=Vofflur; Donut=Doughnut; Trifle; Sundae=Ice cream sundae; Jelly=Jello=Gelatin; Mousse=Chocolate mousse; Fruit salad; Panna cotta; Sorbet; Éclair=Eclair; Macaron=Macaroon; Crêpe=Crepe; Pavlova; Apple crumble=Crumble; Custard; Rice pudding; Lemon meringue pie=Meringue; Churros; Frozen yogurt=Froyo; Milkshake; Banana bread; Fudge; Ice cream cake; Tart; Apple cake; Popsicle=Ice lolly; S'mores; Chocolate fondue=Fondue; Strawberries and cream; Marshmallow=Marshmallows
3: Banoffee pie; Baklava; Flan=Crème caramel=Creme caramel; Profiteroles=Profiterole; Cannoli; Sticky toffee pudding; Bread and butter pudding=Bread pudding; Gelato; Baked Alaska; Black Forest gateau=Black Forest cake; Knickerbocker glory; Eton mess; Spotted dick; Cobbler=Peach cobbler; Mochi; Tres leches=Tres leches cake; Pastel de nata=Custard tart; Strudel=Apple strudel; Fondant=Lava cake=Chocolate fondant; Cinnamon roll=Cinnamon bun; Danish=Danish pastry; Carrot cake; Red velvet cake=Red velvet; Victoria sponge=Victoria sandwich; Muffin; Rocky road; Parfait; Semifreddo; Tarte tatin; Pecan pie; Key lime pie; Pumpkin pie; Banana split; Skyr; Blondie=Blondies; Affogato
4: Kulfi; Gulab jamun; Halo-halo; Syllabub; Zabaglione=Zabaione; Clafoutis; Kransekake; Skyrterta=Skyr cake; Vínarterta=Vinarterta; Kleinur=Kleina; Rjómaterta=Cream cake; Ris à l'amande=Ris a la mande; Lamington; Jam roly-poly=Roly-poly; Treacle tart; Bakewell tart; Cranachan; Clootie dumpling; Syrup sponge; Summer pudding; Queen of puddings; Arctic roll; Angel delight; Malva pudding; Melktert=Milk tart; Koeksisters=Koeksister; Basbousa=Namoura; Kunafa=Knafeh; Mille-feuille=Millefeuille=Napoleon; Paris-Brest; Saint-Honoré=Saint Honore; Opera cake; Dacquoise; Financier; Madeleine; Canelé=Canele; Floating island=Île flottante; Soufflé=Souffle; Zuppa inglese; Sfogliatella; Cassata
no: Pizza=Burger=Pasta=Soup=Salad>That's dinner, not dessert!`);
  Q('e-icecream', 'food', 'Name an ice cream flavour', `
1: Vanilla; Chocolate; Strawberry
2: Mint=Mint chocolate chip=Mint choc chip=Mint chocolate=Mint chip; Cookie dough; Cookies and cream=Cookies n cream=Oreo; Pistachio; Caramel=Salted caramel; Coffee; Rocky road; Raspberry; Banana; Lemon; Mango; White chocolate; Dark chocolate; Snickers; Kinder=Kinder Bueno=Bueno; Melon; Apple; Reese's
3: Coconut; Hazelnut; Bubblegum=Bubble gum=Smurf; Cotton candy=Candy floss; Neapolitan; Butter pecan; Toffee; Peanut butter; Cherry; Blueberry; Peach; Tutti frutti; Birthday cake=Cake batter; Brownie=Chocolate brownie; Fudge; Honeycomb; Praline; Maple walnut; Cheesecake=Strawberry cheesecake; Green tea=Matcha; Stracciatella; Cinnamon; Nutella; Black cherry; Pecan; Orange; Lime; Blackcurrant; Chocolate chip; Dulce de leche; Mocha; Rainbow=Rainbow sherbet; Chocolate chip cookie dough; Rum raisin=Rum and raisin; Butterscotch; Daim; Pear; Superman; Marshmallow; Phish Food; Yogurt=Yoghurt; Blackberry
4: Lavender; Liquorice=Licorice=Lakkrís=Lakkris; Black sesame; Ube; Taro; Durian; Red bean; Tiramisu; Pumpkin; Gingerbread; Eggnog; Chai; Honey; Earl Grey; Cardamom; Rose; Violet; Elderflower; Basil; Olive oil; Avocado; Bacon; Skyr; Rye bread=Rúgbrauð=Rugbraud; Passion fruit; Guava; Lychee; Pomegranate; Pineapple; Watermelon; Cantaloupe; Macadamia; Pralines and cream; Moose tracks; Blue Moon; Spumoni; Bubble tea; Salted licorice=Salmiak; Maple; Lemon curd; Apple pie; Cherry Garcia; Mochi; Churro; Horchata
no: Sprinkles=Cone=Wafer=Sauce=Syrup=Topping>That goes on the ice cream! Which flavour?
strip: icecream$;flavou?r$`);
  Q('e-fastfood', 'brands', 'Name a fast food chain', `
1: McDonald's=McDonalds=Maccas=Maccy D's=Mickey D's=Mcd; KFC=Kentucky Fried Chicken; Burger King=BK; Subway; Pizza Hut; Domino's=Dominos=Domino's Pizza
2: Taco Bell; Wendy's=Wendys; Papa John's=Papa Johns; Dunkin'=Dunkin Donuts=Dunkin; Five Guys; Chick-fil-A=Chick fil A; Popeyes; Nando's=Nandos; Starbucks
3: Arby's=Arbys; Sonic; Jack in the Box; In-N-Out=In N Out; Little Caesars=Little Caesar's; Carl's Jr=Carls Jr=Hardee's=Hardees; White Castle; Shake Shack; Panda Express; Chipotle; Krispy Kreme; Tim Hortons=Tim Horton's; Greggs; Pret=Pret a Manger; Wagamama; Hesburger; Max=Max Burgers; Jollibee; Dairy Queen=DQ; A&W; Culver's=Culvers; Panera=Panera Bread; Quiznos; Jimmy John's=Jimmy Johns; Jersey Mike's=Jersey Mikes; Cinnabon; Baskin-Robbins=Baskin Robbins; Hungry Jack's=Hungry Jacks; Wimpy; Metro; Serrano; Long John Silver's; Hamborgarafabrikkan=Fabrikkan
4: Whataburger; Del Taco; El Pollo Loco; Church's Chicken=Churchs; Bojangles; Zaxby's=Zaxbys; Raising Cane's=Raising Canes; Wingstop; Buffalo Wild Wings; Sbarro; Auntie Anne's=Auntie Annes; Lotteria; Mos Burger; Yoshinoya; Oporto; Grill'd; Guzman y Gomez; Nordsee; Telepizza; Papa Murphy's; Round Table Pizza; Orange Julius; Wienerschnitzel; Freddy's; Smashburger; Steak 'n Shake=Steak n Shake; American Style; Hlöllabátar=Hlollabatar; Aktu Taktu; Nonnabiti; Hamborgarabúllan=Búllan=Bullan=Tommi's Burger Joint
no: Restaurant=Takeaway=Fast food=Cafe>Give it a name!`);
  Q('e-softdrink', 'brands', 'Name a fizzy drink brand (soda or pop)', `
1: Coca-Cola=Coke=Coca Cola=Diet Coke=Coke Zero=Cola=Coca-Cola Zero; Pepsi=Pepsi Max=Pepsi Zero; Fanta; Sprite=Sprite Zero; 7 Up=7up=Seven Up
2: Dr Pepper=Dr. Pepper=Dr Pepper Zero; Mountain Dew=Mtn Dew; Red Bull; Monster=Monster Energy; Schweppes; Irn-Bru=Irn Bru; Mirinda; Tango; Vimto
3: Appelsín=Appelsin=Egils Appelsín; Lilt; Orangina; Appletiser; Canada Dry; A&W Root Beer=Root beer=A&W; Barq's=Barqs; Crush=Orange Crush; Fresca; Sunkist; Squirt; Mello Yello; Sierra Mist; Faygo; Cherry Coke; San Pellegrino=Sanpellegrino; Perrier; Fentimans; Inca Kola; Lucozade; Rockstar; Relentless; Celsius; Faxe Kondi; Mug=Mug Root Beer; Starry
4: Bundaberg; Moxie; Cheerwine; Big Red; Jarritos; Ramune; Kofola; Fritz-Kola=Fritz Kola; Club-Mate=Club Mate; Mezzo Mix=Mezzo; RC Cola=Royal Crown Cola; Tab; Surge; Jolt Cola=Jolt; Ting; Kristall; Toppur; Egils Malt=Malt; Rubicon; Um Bongo; Tizer; Lemon and Paeroa=L&P; Dandelion and Burdock; Cresta; Panda Pops; Pocari Sweat
no: Water=Milk=Juice=Tea=Coffee>Not fizzy!; Beer=Champagne=Prosecco=Cider>Fizzy, but not for kids!; Soda=Pop=Fizzy drink=Soft drink>That's the kind of drink. Name a brand!`);
  Q('e-cereal', 'food', 'Name a breakfast cereal', `
1: Cheerios; Corn Flakes=Cornflakes=Kornflex; Frosties=Frosted Flakes; Coco Pops; Lucky Charms; Fruit Loops=Froot Loops; Weetabix
2: Rice Krispies=Rice Crispies=Rice Bubbles; Special K; Shreddies; Shredded Wheat; Cap'n Crunch=Captain Crunch; Cocoa Puffs; Trix; Cinnamon Toast Crunch=Cinnamon crunch; Golden Grahams; Sugar Puffs=Honey Monster Puffs; Crunchy Nut=Crunchy Nut Cornflakes; Porridge=Oatmeal=Oats=Hafragrautur; Muesli; Granola
3: Count Chocula; Frankenberry; Apple Jacks; Corn Pops; Kix; Chex; Cookie Crisp; Raisin Bran; All-Bran=All Bran; Bran Flakes; Alpen; Ready Brek; Reese's Puffs; Nesquik; Chocapic; Fruity Pebbles; Cocoa Pebbles; Honey Bunches of Oats; Quaker Oats; Smacks=Honey Smacks; Oreo O's=Oreo Os; Golden Nuggets; Golden Crisp; Honey Nut Cheerios=Honey Nut=Honey Cheerios; Waffle Crisp; Wheaties; Life; Quisp; Krave; Honeycomb; French Toast Crunch; Fiber One; Chocolate Cheerios
4: Grape-Nuts=Grape Nuts; Frosted Mini-Wheats=Mini-Wheats=Mini Wheats; Total; Kashi; Cream of Wheat; Weetos; Ricicles; Start; Fruit 'n Fibre=Fruit and Fibre; Sultana Bran; Choco Krispies=Chocos; Boo Berry; Product 19; Puffa Puffa Rice; Honey Loops; Cini Minis; Curiously Cinnamon; Lion; Wheatena; Multigrain Cheerios; Special K Red Berries; Coco Shreddies
no: Bread=Toast=Eggs=Bacon=Pancakes=Yoghurt>Breakfast, but not a cereal!; Milk>That goes on the cereal! Name the cereal.
strip: cereal$`);
  Q('e-sauce', 'food', 'Name a sauce or a dip', `
1: Ketchup=Tomato sauce=Catsup=Tómatsósa=Tomatsosa=Tomato ketchup; Mayonnaise=Mayo=Majónes=Majones; Mustard; BBQ sauce=Barbecue sauce=BBQ=Barbecue; Soy sauce=Soya sauce
2: Gravy; Hot sauce=Chilli sauce=Chili sauce=Sriracha=Tabasco; Pesto; Salsa; Guacamole; Hummus; Sweet and sour sauce=Sweet and sour; Cheese sauce; Ranch=Ranch dressing; Garlic sauce=Garlic mayo; Tartar sauce=Tartare sauce=Tartare; Curry sauce; Salad dressing; Bolognese=Bolognese sauce; Alfredo=Alfredo sauce; Apple sauce=Applesauce; Chocolate sauce=Chocolate syrup; Caramel sauce; Tzatziki; Blue cheese=Blue cheese dip; Pizza sauce; Spicy mayo; Garlic butter
3: Hollandaise; Worcestershire sauce=Worcester sauce=Worcestershire; Mint sauce; Cranberry sauce; Teriyaki=Teriyaki sauce; Oyster sauce; Hoisin=Hoisin sauce; Fish sauce; Peri-peri=Piri piri; Chimichurri; Aioli; Remoulade=Rémoulade=Remúlaði; Béarnaise=Bearnaise; Marinara; Arrabbiata; Carbonara; Béchamel=Bechamel; Buffalo sauce=Buffalo; Honey mustard; Thousand Island; Caesar dressing=Caesar; Sweet chilli sauce=Sweet chili sauce=Sweet chili; Wasabi; Horseradish; Harissa; Tahini; Satay sauce=Peanut sauce=Satay; Tikka masala=Tikka masala sauce; Korma; Chutney=Mango chutney; Raita; Brown sauce=HP Sauce; Vinaigrette; Cocktail sauce=Marie Rose sauce=Kokteilsósa=Kokteilsosa; Nacho cheese; Sour cream; Queso=Queso dip; Szechuan sauce=Sichuan sauce; Pepper sauce=Peppercorn sauce; Mushroom sauce; Vinegar; Steak sauce=A1; Chipotle=Chipotle mayo; Onion dip=French onion dip; Cream sauce; Salad cream
4: Ponzu; Tonkatsu sauce; Gochujang; Ssamjang; Plum sauce; Duck sauce; Black bean sauce; XO sauce; Velouté=Veloute; Espagnole; Demi-glace; Mornay; Beurre blanc; Salsa verde; Tapenade; Muhammara; Zhug; Toum; Romesco; Mole; Sambal; Baba ganoush=Baba ghanoush; Puttanesca; Chermoula; Gribiche; Nam jim; Nuoc cham; Jus; Coulis; Hot honey; Fry sauce; Burger sauce=Special sauce=Big Mac sauce=Hamborgarasósa
no: Salt=Pepper=Sugar>A seasoning, not a sauce!`);

  Q('e-bird', 'animals', 'Name a bird', `
1: Eagle=Bald eagle=Golden eagle=Sea eagle=Örn=Orn; Owl=Barn owl=Snowy owl=Tawny owl; Penguin=Emperor penguin=King penguin; Parrot; Duck; Pigeon; Robin
2: Swan=Álft=Alft; Crow; Seagull=Gull=Máfur=Mafur; Sparrow; Hawk; Flamingo; Peacock=Peafowl; Ostrich; Hummingbird; Goose=Gæs=Gaes=Geese; Chicken=Hen=Rooster=Baby chick; Turkey; Falcon; Woodpecker; Dove=Dove bird; Puffin=Lundi; Kiwi; Pelican; Toucan; Stork; Raven=Hrafn; White-tailed eagle
3: Magpie; Starling; Blackbird; Finch; Heron; Kingfisher; Vulture; Cockatoo; Budgie=Budgerigar=Parakeet; Canary; Cuckoo; Emu; Albatross; Condor; Crane; Cormorant; Kestrel; Osprey; Nightingale; Wren; Blue jay=Bluejay; Cardinal; Thrush=Þröstur=Throstur; Lark=Skylark; Swallow=Barn swallow; Swift; Arctic tern=Tern=Kría=Kria; Oystercatcher; Pheasant; Quail; Partridge; Grouse; Ptarmigan=Rjúpa=Rjupa; Mallard; Gannet; Fulmar; Guillemot; Razorbill; Kittiwake; Skua; Plover=Golden plover=Lóa=Loa; Sandpiper; Curlew; Snipe; Lapwing; Blue tit; Great tit; Mockingbird; Macaw; Cassowary; Harpy eagle; Goldfinch; African grey=African grey parrot
4: Hoopoe; Bee-eater; Oriole; Bittern; Egret; Ibis; Spoonbill; Shoebill; Secretarybird=Secretary bird; Kookaburra; Lyrebird; Rhea; Kakapo; Kea; Takahe; Weka; Tui; Quetzal; Lorikeet; Cockatiel; Lovebird; Hornbill; Bird of paradise; Frigatebird; Booby; Tropicbird; Petrel; Shearwater; Auk; Great auk=Garefowl; Dodo; Moa; Roadrunner; Whippoorwill; Nighthawk; Nightjar; Dipper; Redwing=Skógarþröstur=Skogarthrostur; Fieldfare; Waxwing; Snow bunting=Bunting=Snjótittlingur=Snjotittlingur; Redpoll; Brambling; Linnet; Siskin; Goldcrest; Treecreeper; Nuthatch; Chiffchaff; Wagtail; Pipit; Redstart; Wheatear; Stonechat; Dunnock; Jay; Chough; Jackdaw; Rook; Merlin=Smyrill; Gyrfalcon=Fálki=Falki; Peregrine falcon=Peregrine; Buzzard; Harrier; Red kite=Kite; Sparrowhawk; Goshawk; Eider=Eider duck=Æðarfugl=Aedarfugl; Teal; Wigeon; Pintail; Shoveler; Goldeneye; Harlequin duck; Long-tailed duck; Scoter; Merganser; Goosander; Red-throated diver=Diver=Loon; Grebe; Coot; Moorhen; Corncrake; Dunlin; Knot; Sanderling; Turnstone; Redshank=Stelkur; Greenshank; Godwit; Whimbrel=Spói=Spoi; Phalarope; Snow goose; Brent goose; Pink-footed goose; Barnacle goose; Greylag goose; Whooper swan; Hoatzin
no: Bat>A mammal, not a bird!; Butterfly=Bee=Fly=Bumblebee=Wasp=Dragonfly>It flies, but it's not a bird!; Phoenix=Dragon=Pterodactyl=Pterosaur>Not a (real) bird!`);
  Q('e-fish', 'animals', 'Name a kind of fish', `
1: Salmon=Lax=Atlantic salmon; Tuna; Cod=Þorskur=Thorskur; Goldfish; Shark=Hákarl=Hakarl=Great white shark=Whale shark=Hammerhead shark; Trout=Silungur
2: Haddock=Ýsa=Ysa; Herring=Síld=Sild; Sardine; Mackerel=Makríll=Makrill; Carp; Pike=Pike fish; Eel; Swordfish; Clownfish=Nemo=Anemonefish; Piranha; Stingray; Seahorse; Catfish; Tilapia; Anchovy; Bass=Sea bass; Perch; Halibut=Lúða=Luda; Plaice=Skarkoli; Sole=Dover sole; Flounder; Snapper=Red snapper; Barracuda; Pufferfish=Fugu=Blowfish; Angelfish; Guppy; Betta=Siamese fighting fish=Betta fish; Koi; Marlin; Mahi-mahi=Dolphinfish; Manta ray=Manta; Lionfish; Ray=Rays
3: Arctic char=Char=Charr=Bleikja; Capelin=Loðna=Lodna; Wolffish=Steinbítur=Steinbitur; Monkfish=Anglerfish; Skate; Lumpfish=Lumpsucker; Redfish=Ocean perch=Karfi; Pollock=Pollack=Saithe=Coley=Ufsi; Ling; Hake; Turbot; Brill; Dab; Gurnard; John Dory; Grouper; Parrotfish; Triggerfish; Blue tang=Surgeonfish=Dory; Wrasse; Butterflyfish; Remora; Oarfish; Sunfish=Ocean sunfish=Mola mola; Flying fish; Sturgeon; Gar; Arapaima; Pacu; Zander=Pikeperch; Roach; Rudd; Tench; Bream; Chub; Barbel; Minnow; Stickleback; Grayling; Whitefish; Smelt; Shad; Sprat; Pilchard; Whitebait; Rainbow trout; Brown trout=Sea trout=Urriði=Urridi; Muskie=Muskellunge; Walleye; Bluegill; Largemouth bass; Mudskipper; Lungfish; Coelacanth; Hagfish; Lamprey; Sailfish; Wahoo; Bonito; Skipjack; Albacore; Tarpon; Bonefish; Bluefin tuna=Bluefin; Moray eel=Moray; Whiting
4: Opah=Moonfish; Barreleye; Viperfish; Lanternfish; Hatchetfish; Gulper eel; Fangtooth; Blobfish; Football fish; Dragonfish; Stonefish; Scorpionfish; Frogfish; Leafy sea dragon=Sea dragon; Pipefish; Cleaner wrasse; Garibaldi; Moorish idol; Archerfish; Electric eel; Electric ray; Sawfish; Guitarfish; Ghost shark=Chimaera=Ratfish; Toadfish; Lingcod; Sablefish=Black cod; Orange roughy; Patagonian toothfish=Chilean sea bass; Escolar; Bichir; Paddlefish; Alligator gar; Snakehead; Arowana; Discus; Oscar; Cichlid; Neon tetra=Tetra; Molly; Platy; Swordtail; Zebrafish=Danio; Loach; Pleco=Plecostomus; Corydoras; Gourami; Rasbora; Rainbowfish; Killifish; Hlýri=Hlyri
no: Whale=Dolphin=Porpoise=Orca=Seal=Walrus>Lives in the sea, but it's a mammal!; Jellyfish=Starfish=Octopus=Squid=Crab=Lobster=Shrimp=Prawn=Oyster=Mussel>Lives in the water, but it's not a fish!; Mermaid>Not real!; Fish and chips=Fish fingers>Ha! A live one, please.`);
  Q('e-sea', 'animals', 'Name an animal that lives in the sea', `
1: Shark=Great white shark=Hammerhead shark=Whale shark=Basking shark=Tiger shark=Bull shark=Greenland shark; Whale; Dolphin; Octopus; Jellyfish; Crab; Fish
2: Starfish=Sea star; Seahorse; Turtle=Sea turtle; Seal=Harbor seal; Squid; Lobster; Shrimp=Prawn; Clownfish; Stingray; Eel; Orca=Killer whale; Walrus; Sea lion; Penguin; Sea otter=Otter; Manatee=Sea cow; Sea urchin=Urchin; Oyster; Clam; Mussel; Coral; Narwhal; Beluga=Beluga whale; Humpback whale=Humpback; Blue whale; Salmon; Tuna; Cod; Pufferfish; Swordfish; Manta ray; Mackerel; Haddock; Herring; Halibut; Sardine; Sea snail; Polar bear
3: Sea anemone=Anemone; Sea cucumber; Barnacle; Hermit crab; Moray eel; Anglerfish; Barracuda; Marlin; Sea snake; Sea slug=Nudibranch; Krill; Plankton; Sponge; Nautilus; Cuttlefish; Portuguese man o' war=Man o' war; Box jellyfish; Giant squid; Colossal squid; Vampire squid; Blue-ringed octopus; Mantis shrimp; Horseshoe crab; Spider crab; King crab; Dugong; Elephant seal; Leopard seal; Harp seal; Sperm whale; Minke whale; Fin whale; Pilot whale; Porpoise; Bottlenose dolphin; Lionfish; Sunfish; Dolphinfish=Mahi-mahi; Sea dragon; Scallop; Limpet; Whelk; Conch; Sea bass; Flounder
4: Dumbo octopus; Fangtooth; Gulper eel; Blobfish; Barreleye; Lanternfish; Hagfish; Lamprey; Sea pen; Feather star; Brittle star; Sand dollar; Sea lily; Giant tube worm=Tube worm; Bristle worm; Sea angel; Sea butterfly; Pyrosome; Salp; Comb jelly; Siphonophore; Lion's mane jellyfish=Lion's mane; Moon jellyfish; Sea gooseberry; Goose barnacle; Pistol shrimp=Snapping shrimp; Cleaner shrimp; Giant clam; Cowrie; Abalone; Periwinkle; Sea hare; Chiton; Triton
no: Seaweed=Kelp=Algae>That's a plant (more or less), not an animal!; Mermaid=Kraken=Sea monster=Loch Ness Monster=Nessie>Not real!; Frog=Toad=Duck=Swan>Not a sea animal!`);
  Q('e-safari', 'animals', 'Name an animal that lives in Africa', `
1: Lion; Elephant=African elephant; Giraffe; Zebra; Hippo=Hippopotamus=Pygmy hippo; Rhino=Rhinoceros=Black rhino=White rhino; Cheetah
2: Leopard; Gorilla; Monkey; Crocodile; Meerkat; Warthog; Hyena; Wildebeest=Gnu; Antelope; Gazelle; Baboon; Ostrich; Flamingo; Buffalo=Cape buffalo=African buffalo; Chimpanzee=Chimp; Camel=Dromedary; Vulture; Impala; Jackal; Lemur; Snake; Tortoise; Lizard; Eagle; Bat; Rat; Spider; Mosquito; Ant; Hare; Fox; Hedgehog; Goat; Cow=Cattle; Dog; Cat; Bird; Ape; Parrot
3: Springbok; Kudu; Oryx; Eland; African wild dog=Wild dog=Painted dog; Aardvark; Pangolin; Okapi; Mongoose; Serval; Caracal; Black mamba=Mamba; Cobra; Python; Chameleon; Honey badger; Bat-eared fox; Fennec fox; Dik-dik; Topi; Hartebeest; Sable antelope; Roan antelope; Waterbuck; Bushbuck; Nyala; Gerenuk; Duiker; Klipspringer; Steenbok; Oribi; Reedbuck; Bonobo; Mandrill; Colobus monkey=Colobus; Vervet monkey=Vervet; Gelada; Aye-aye; Marabou stork; Secretary bird=Secretarybird; Shoebill; Hornbill; Lilac-breasted roller; Weaver bird=Weaver; Guinea fowl; African grey parrot; Crowned crane; Dung beetle; Tsetse fly; Termite; Hyrax=Rock hyrax; Bushbaby=Galago; Genet; Civet; Naked mole rat; Springhare; Porcupine; Turtle=Sea turtle; Donkey=Wild ass; Goliath frog
4: Zorilla; Elephant shrew; Aardwolf; Bongo; Sitatunga; Lechwe; Puku; Gemsbok; Blesbok; Bontebok; Addax; Dama gazelle; Thomson's gazelle=Tommy; Grant's gazelle; Hirola; Sassaby; Beisa oryx; Mountain gorilla; Western lowland gorilla; Drill; Mangabey; Patas monkey; Guenon; Diana monkey; Potto; Fossa; Tenrec; Indri; Sifaka; Ring-tailed lemur; Flap-necked chameleon; Nile monitor; Rock python; Puff adder; Boomslang; Gaboon viper; Spitting cobra; Egyptian cobra; Nile crocodile; African penguin=Jackass penguin=Penguin; Cape fur seal; Kori bustard; Saddle-billed stork; Bateleur; Fish eagle=African fish eagle; Lappet-faced vulture; Southern ground hornbill; Red-billed quelea; Sociable weaver; Oxpecker; Hamerkop; Lesser flamingo; Greater flamingo; Goliath beetle; Driver ant; Army ant; Locust; Mopane worm; Scorpion; Baboon spider
no: Tiger=Panda=Kangaroo=Koala=Polar bear=Bear>That one doesn't live in Africa!`);
  Q('e-pet', 'animals', 'Name a pet', `
1: Dog=Golden Retriever=Puppy; Cat=Kitten; Fish=Goldfish; Rabbit=Bunny; Hamster=Dwarf hamster
2: Guinea pig; Parrot; Budgie=Budgerigar; Tortoise=Turtle; Mouse; Rat; Snake; Lizard; Horse=Pony; Canary; Gerbil; Ferret; Chinchilla; Hedgehog; Frog; Gecko=Leopard gecko; Bearded dragon; Bird=Birds; Ants=Ant farm=Ant
3: Hermit crab; Tarantula=Spider; Chameleon; Iguana; Cockatiel; Lovebird; Axolotl; Stick insect; Sugar glider; Degu; Pig=Mini pig=Pot-bellied pig; Goat; Duck; Chicken; Salamander; Newt; Snail; Tropical fish; Betta=Siamese fighting fish=Betta fish; Guppy; Cockatoo; Macaw; Finch; Pigeon; Monkey; Piranha; Scorpion; Millipede; Corn snake; Ball python=Python; Boa constrictor=Boa; Alpaca; Llama; Donkey; Skunk; Fennec fox; Raccoon; Capybara; Chipmunk; Squirrel; Owl; Praying mantis; Seahorse; Crayfish; Shrimp; Crab; Parakeet
4: Kinkajou; Tenrec; Dormouse; Hawk=Falcon; Jellyfish; Hissing cockroach=Cockroach; Giant African land snail; Emu; Ostrich; Cow; Sheep; Lamb; Fox; Wallaby; Kangaroo; Meerkat; Otter; Lemur; Coati; Genet; Serval; Bobcat; Lynx; Wolf-dog=Wolfdog; Dingo; Quail; Peacock; Turkey; Swan; Goose=Geese; Mongoose; Opossum; Bush baby=Bushbaby; Marmoset; Tamarin; Capuchin; Sloth; Armadillo; Anteater; Pygmy goat
no: Lion=Tiger=Elephant=Giraffe=Bear=Wolf=Shark=Crocodile>Not really a pet!; Tamagotchi=Furby=Robot dog=Teddy bear>Not a real one!`);
  Q('e-reptile', 'animals', 'Name a reptile or an amphibian', `
1: Snake; Lizard; Crocodile=Croc; Turtle; Frog=Common frog=Red eyed tree frog
2: Alligator; Gecko; Toad; Tortoise; Chameleon; Iguana; Salamander; Newt; Komodo dragon=Komodo; Cobra; Python; Axolotl; Bearded dragon; Tadpole; Water snake
3: Rattlesnake; Anaconda; Boa constrictor=Boa; Viper; Adder; Mamba=Black mamba; Monitor lizard=Monitor; Gila monster; Caiman; Gharial=Gavial; Tuatara; Skink; Slow worm=Slowworm; Anole; Basilisk; Horned lizard=Horned toad; Frilled lizard; Cane toad; Bullfrog; Tree frog; Poison dart frog=Poison frog=Dart frog; Hellbender; Mudpuppy; Leatherback turtle=Leatherback; Snapping turtle; Terrapin; Sea turtle; Giant tortoise=Galápagos tortoise=Galapagos tortoise; Marine iguana; Thorny devil; Sidewinder; Taipan; Copperhead; Cottonmouth=Water moccasin; Coral snake; Garter snake; Corn snake; King cobra; Grass snake; Hognose snake=Hognose; Leopard gecko; Crested gecko; Glass frog; Natterjack; Fire salamander; Great crested newt; Red-eared slider; Blue-tongued skink=Blue tongue skink; Water monitor
4: Caecilian; Olm; Boomslang; Bushmaster; Smooth snake; Milk snake; Rat snake; Tegu; Agama; Uromastyx; Day gecko; Tokay gecko; Goliath frog; Tiger salamander; Chinese giant salamander=Giant salamander; Hawksbill turtle=Hawksbill; Loggerhead turtle=Loggerhead; Green turtle=Green sea turtle; Softshell turtle; Matamata; Alligator snapping turtle; Sea snake; Flying lizard=Draco; Flying snake; Glass lizard; Chuckwalla; Water dragon; Jackson's chameleon; Panther chameleon; Veiled chameleon; Rhinoceros iguana; Green anaconda; Reticulated python; Burmese python; Ball python=Royal python; Tree boa; Emerald tree boa; Gaboon viper; Puff adder; Saw-scaled viper; Fer-de-lance; Eyelash viper; Death adder; Tiger snake; Sand lizard; Common lizard; Wall lizard; Green lizard
no: Dinosaur=T-Rex=Tyrannosaurus=Velociraptor=Triceratops>Long extinct! Name one that is alive today.; Fish=Shark=Whale=Dolphin>That's a fish or a mammal!; Worm=Snail=Slug>Not a reptile or an amphibian!; Dragon>Not real!`);
  Q('e-catbreed', 'animals', 'Name a cat breed', `
1: Siamese=Siamese cat; Persian=Persian cat; Maine Coon; Bengal=Bengal cat; Ragdoll
2: British Shorthair; Sphynx=Sphynx cat=Hairless cat=Hairless=Naked cat; Scottish Fold; Abyssinian; Burmese; Russian Blue; Norwegian Forest Cat=Norwegian Forest=Skogkatt=Forest cat; Birman; Savannah; Himalayan
3: American Shorthair; Devon Rex; Cornish Rex; Turkish Angora=Angora; Turkish Van; Oriental Shorthair; Manx; Siberian=Siberian cat; Exotic Shorthair; Ragamuffin; Tonkinese; Balinese; Chartreux; Egyptian Mau; Ocicat; Somali; Singapura; Korat; Bombay; Burmilla; American Curl; Japanese Bobtail; Selkirk Rex; LaPerm; Munchkin; Nebelung; Havana Brown; Snowshoe; Toyger; Pixie-bob=Pixiebob
4: American Bobtail; American Wirehair; Australian Mist; Bambino; Cheetoh; Colorpoint Shorthair; Cymric; Donskoy; Dwelf; European Shorthair; German Rex; Javanese; Kinkalow; Lykoi; Minskin; Napoleon; Ojos Azules; Oriental Longhair; Peterbald; Serengeti; Sokoke; Thai; Ukrainian Levkoy; York Chocolate; Chantilly-Tiffany=Chantilly; Asian; Arabian Mau; Chausie; Khao Manee; Kurilian Bobtail; Highlander; Aphrodite Giant; Birman Snowshoe
no: Black cat=Ginger cat=Orange cat=White cat=Calico=Tabby=Tortoiseshell=Tuxedo=Moggy=Moggie>That's a colour or a pattern, not a breed!; Lion=Tiger=Cheetah=Leopard>A big cat, but not a pet breed!
strip: cats?$`);
  Q('e-monkey', 'animals', 'Name a monkey or an ape', `
1: Gorilla=Silverback gorilla; Chimpanzee=Chimp; Orangutan=Orang-utan=Orangutang; Baboon; Capuchin=Capuchin monkey
2: Spider monkey; Howler monkey=Howler; Mandrill; Gibbon; Bonobo; Marmoset; Squirrel monkey; Proboscis monkey; Rhesus monkey=Rhesus macaque=Rhesus; Macaque; Colobus monkey=Colobus; Vervet monkey=Vervet; Tamarin; Snow monkey=Japanese macaque; Barbary macaque=Barbary ape; Siamang; King Kong
3: Gelada; Golden lion tamarin; Emperor tamarin; Titi monkey=Titi; Saki; Uakari; Langur; Snub-nosed monkey=Golden snub-nosed monkey; Drill; Patas monkey; Guenon; Mangabey; Diana monkey; Night monkey=Owl monkey; Woolly monkey; Muriqui=Woolly spider monkey; Pygmy marmoset=Finger monkey; Lar gibbon; Mountain gorilla; Sumatran orangutan; Bornean orangutan; Western gorilla; Eastern gorilla; Black howler; Red howler; Hanuman langur; Silverback
4: Allen's swamp monkey; Bald uakari; De Brazza's monkey; Dusky titi; Gray-cheeked mangabey; Hamadryas baboon=Hamadryas; Olive baboon; Chacma baboon; Yellow baboon; Guinea baboon; Gelada baboon; Kipunji; Lowland gorilla; Moor macaque; Pig-tailed macaque; Lion-tailed macaque; Crab-eating macaque=Long-tailed macaque; Stump-tailed macaque; Tonkean macaque; Celebes crested macaque=Crested black macaque; Douc langur=Douc; Francois' langur; Purple-faced langur; Red colobus; Olive colobus; Black colobus; Mona monkey; Putty-nosed monkey; Red-tailed monkey; Blue monkey; Sykes' monkey; Spot-nosed monkey; Talapoin; Goeldi's monkey; Pied tamarin; Cotton-top tamarin; Saddle-back tamarin; Bearded saki; Monk saki; Red-faced spider monkey; Black spider monkey; Bolivian squirrel monkey
no: Lemur=Aye-aye=Loris=Bushbaby=Galago=Tarsier>A primate, but not a monkey or an ape!; Human=Man=Woman=Person>Technically an ape, ha! Name a furry one.; Curious George=Donkey Kong=Abu=Rafiki=King Louie>A famous monkey or ape, but which kind?`);

  Q('e-sport', 'sport', 'Name a sport', `
1: Football=Soccer=Fótbolti=Fotbolti; Basketball=Körfubolti=Korfubolti; Tennis; Swimming=Sund=Swim; Baseball; Golf; Rugby
2: American football=Gridiron=NFL; Cricket; Volleyball; Athletics=Track and field=Running=Marathon=Track; Boxing; Gymnastics; Cycling=Biking; Skiing=Alpine skiing=Downhill skiing; Hockey=Field hockey; Ice hockey; Badminton; Table tennis=Ping pong; Handball=Handbolti; Skateboarding; Surfing; Wrestling; Archery; Horse riding=Riding=Equestrian=Horseback riding; Karate; Judo; Taekwondo; Diving; Rowing; Sailing=Yachting; Snowboarding; Ice skating=Figure skating; Darts; Snooker=Pool=Billiards; Bowling; Fencing; Weightlifting; Triathlon; Cheerleading=Cheer; Minigolf; Powerlifting; CrossFit; Motocross=Motorcross; Arm wrestling; Trampolining=Trampoline; Breaking=Breakdancing
3: Water polo; Curling; Lacrosse; Netball; Squash; Rounders; Softball; Polo; Shooting; Climbing=Rock climbing; Bobsled=Bobsleigh; Luge; Skeleton; Speed skating; Biathlon; Ski jumping; Cross-country skiing; Modern pentathlon=Pentathlon; Decathlon; Javelin; Shot put; High jump; Long jump; Pole vault; Hurdles; Sprinting=Sprint; Canoeing; Kayaking; Windsurfing; Kitesurfing; Paddleboarding=SUP; Water skiing; Wakeboarding; BMX; Mountain biking; Motor racing=Formula 1=F1=Motorsport=Racing; Motorcycling=MotoGP; Rallying=Rally; Karting=Go-karting=Kart racing; Gaelic football; Hurling; Australian rules football=Aussie rules=AFL=Australian football; Kabaddi; Sumo; Mixed martial arts=MMA=UFC; Kickboxing; Muay Thai; Parkour; Orienteering; Fishing=Angling; Paintball; Esports=eSports; Chess; Rugby league; Rugby sevens; Hunting; Scuba diving; Bodybuilding; Jump rope=Skipping
4: Sepak takraw; Korfball; Ultimate frisbee=Ultimate=Frisbee; Disc golf; Pickleball; Padel; Real tennis; Jai alai=Pelota; Bossaball; Underwater hockey; Tchoukball; Shinty; Bandy; Floorball; Roller derby; Skijoring; Tug of war; Cheese rolling; Wife carrying; Sheepdog trials; Bog snorkelling; Sled dog racing=Mushing; Glíma=Glima; Beach volleyball; Beach soccer; Futsal; Aikido; Capoeira; Jiu-jitsu=Jujitsu=Brazilian jiu-jitsu; Kendo; Sambo; Savate; Hapkido; Krav Maga; Cyclo-cross; Speedway; Drag racing; Stock car racing=NASCAR; Dressage; Show jumping; Eventing; Steeplechase; Hammer throw; Discus; Race walking; Ski mountaineering; Telemark; Freestyle skiing; Snowboard cross; Slopestyle; Halfpipe; Snowshoeing; Ice climbing; Canyoning; Abseiling; Caving=Potholing; Bouldering; Slacklining; Base jumping; Skydiving; Paragliding; Hang gliding; Dodgeball; Kickball; Tetherball; Cornhole; Pétanque=Petanque=Boules; Bocce; Croquet; Lawn bowls=Bowls; Skittles; Shuffleboard; Table football=Foosball; Air hockey
no: Ball=Pitch=Stadium=Court=Gym>That's where or what you play with. Name the sport itself!; Yoga=Pilates=Gaming>Fun, but not a sport!`);
  Q('e-club', 'sport', 'Name a football (soccer) club', `
1: Real Madrid; Barcelona=FC Barcelona=Barca; Manchester United=Man United=Man Utd=Man U; Liverpool; Chelsea; Arsenal; Manchester City=Man City
2: Bayern Munich=Bayern=Bayern München; Juventus=Juve; Paris Saint-Germain=PSG; AC Milan=Milan; Inter Milan=Inter=Internazionale; Tottenham=Spurs=Tottenham Hotspur; Atlético Madrid=Atletico Madrid=Atletico; Borussia Dortmund=Dortmund=BVB; Ajax; Celtic; Rangers; Napoli; Newcastle=Newcastle United; West Ham=West Ham United; Everton; Aston Villa=Villa; Leicester City=Leicester; Roma=AS Roma; Benfica; Porto=FC Porto; Boca Juniors; River Plate; Flamengo; Santos
3: Leeds United=Leeds; Wolverhampton Wanderers=Wolves; Brighton=Brighton and Hove Albion; Crystal Palace=Palace; Southampton; Fulham; Brentford; Sheffield United; Nottingham Forest=Forest; Watford; Burnley; Norwich City=Norwich; Bournemouth; Lazio; Fiorentina; Atalanta; Sevilla; Valencia; Villarreal; Real Sociedad; Athletic Bilbao=Athletic Club; Real Betis=Betis; Lyon=Olympique Lyonnais; Marseille=Olympique de Marseille; Monaco=AS Monaco; Lille; Bayer Leverkusen=Leverkusen; RB Leipzig=Leipzig; Schalke 04=Schalke; Wolfsburg; Eintracht Frankfurt=Frankfurt; PSV Eindhoven=PSV; Feyenoord; Sporting CP=Sporting Lisbon=Sporting; Galatasaray; Fenerbahçe=Fenerbahce; Beşiktaş=Besiktas; Anderlecht; Club Brugge; Red Bull Salzburg=Salzburg; Shakhtar Donetsk=Shakhtar; Dynamo Kyiv=Dynamo Kiev; Zenit St Petersburg=Zenit; Olympiacos; Panathinaikos; Red Star Belgrade=Crvena Zvezda; Dinamo Zagreb; FC Copenhagen=Copenhagen=FCK; Malmö FF=Malmo=Malmö; Rosenborg; Inter Miami; LA Galaxy; Al Nassr; Al Hilal; Corinthians; Palmeiras; São Paulo=Sao Paulo; Independiente; Racing Club; Club América=Club America; Chivas; Al Ahly; Bologna; Torino; Parma; Werder Bremen=Bremen; Hamburg=Hamburger SV=HSV; Hertha Berlin=Hertha; Stuttgart=VfB Stuttgart; Borussia Mönchengladbach=Gladbach=Monchengladbach; Nice=OGC Nice; Lens=RC Lens; Girona; Celta Vigo=Celta; Getafe; Osasuna; Mallorca; Espanyol; Rayo Vallecano=Rayo; Preston North End=Preston; Al Ittihad
4: Sheffield Wednesday; Derby County=Derby; Ipswich Town=Ipswich; Middlesbrough; Sunderland; Stoke City=Stoke; West Bromwich Albion=West Brom; Swansea City=Swansea; Cardiff City=Cardiff; Blackburn Rovers=Blackburn; Bolton Wanderers=Bolton; Wigan Athletic=Wigan; Portsmouth; Reading; Coventry City; Birmingham City; Queens Park Rangers=QPR; Huddersfield Town; Hull City=Hull; Charlton Athletic=Charlton; Millwall; Luton Town=Luton; Wrexham; Hearts; Hibernian=Hibs; Aberdeen; Dundee United; Motherwell; Twente; AZ Alkmaar=AZ; Standard Liège=Standard Liege; Genk; FC Basel=Basel; Young Boys; Rapid Vienna=Rapid Wien; Slavia Prague; Sparta Prague; Legia Warsaw; Ferencváros=Ferencvaros; Steaua Bucharest=FCSB; Ludogorets; Partizan; Rubin Kazan; Spartak Moscow; CSKA Moscow; Lokomotiv Moscow; Dynamo Moscow; Bodø/Glimt=Bodo Glimt; Brann; Molde; IFK Göteborg=IFK Goteborg; AIK; Djurgården=Djurgarden; HJK Helsinki=HJK; Midtjylland; Brøndby=Brondby; Sydney FC; Melbourne Victory; Urawa Reds; Kashima Antlers; Mamelodi Sundowns; Kaizer Chiefs; Orlando Pirates; Zamalek; Espérance=Esperance; Wydad; Enyimba; TP Mazembe; Peñarol=Penarol; Nacional; Colo-Colo; Olimpia; Estudiantes; San Lorenzo; Vélez Sarsfield=Velez Sarsfield; Grêmio=Gremio; Internacional; Cruzeiro; Atlético Mineiro; Fluminense; Vasco da Gama=Vasco; Botafogo; Alianza Lima; Millonarios; Pachuca; Monterrey; Tigres UANL=Tigres; Cruz Azul; Pumas UNAM=Pumas; Seattle Sounders; Portland Timbers; LAFC; Atlanta United; Toronto FC; New York Red Bulls; Orlando City; Columbus Crew; KR=KR Reykjavík; Valur; Víkingur=Vikingur; Breiðablik=Breidablik; FH; Stjarnan; Fram; ÍBV=IBV; ÍA=Akranes; Keflavík=Keflavik; KA; Fylkir; HK; Grindavík=Grindavik; Selfoss
no: Football=Soccer=Club=Team>That's the sport. Name a club!; Brazil=Germany=France=England=Argentina=Spain>That's a national team, not a club!; Lakers=Yankees=Patriots=Bulls>That's from another sport!`);
  Q('e-disney', 'screen', 'Name a Disney or Pixar movie', `
1: Frozen; The Lion King=Lion King; Aladdin; Moana; Toy Story; Finding Nemo=Nemo; Cinderella
2: Snow White=Snow White and the Seven Dwarfs; Beauty and the Beast; The Little Mermaid=Little Mermaid; Mulan; Tangled; Encanto; Coco; Up; Cars; Inside Out; Zootopia=Zootropolis; Bambi; Dumbo; Pinocchio; The Jungle Book=Jungle Book; 101 Dalmatians=One Hundred and One Dalmatians; Sleeping Beauty; Tarzan; Hercules; Pocahontas; The Incredibles=Incredibles; Monsters Inc=Monsters, Inc.; Ratatouille; WALL-E=Wall-E=Wall E; Big Hero 6; Lilo and Stitch=Lilo & Stitch=Stitch; Brave; Peter Pan; Lady and the Tramp; Alice in Wonderland; The Aristocats=Aristocats; Robin Hood; Fantasia; Toy Story 2; Toy Story 3; Toy Story 5; Elio; The Good Dinosaur; The Nightmare Before Christmas
3: Wreck-It Ralph; Raya and the Last Dragon=Raya; Luca; Turning Red; Soul; Onward; Ralph Breaks the Internet; Bolt; Meet the Robinsons; Chicken Little; Home on the Range; Brother Bear; Treasure Planet; Atlantis; The Emperor's New Groove=Emperor's New Groove; The Princess and the Frog=Princess and the Frog; Winnie the Pooh=Pooh; A Bug's Life=Bugs Life; Monsters University; Finding Dory=Dory; Incredibles 2; Toy Story 4; Cars 2; Cars 3; Elemental; Wish; Strange World; The Rescuers=Rescuers; Oliver and Company; The Fox and the Hound=Fox and the Hound; Mary Poppins; Pirates of the Caribbean; Maleficent; Cruella; The Parent Trap=Parent Trap; Freaky Friday; Enchanted; Pete's Dragon; Tron; High School Musical; Descendants; Lightyear; Moana 2; Inside Out 2; Mufasa; The Sword in the Stone=Sword in the Stone; Fantasia 2000; The Hunchback of Notre Dame=Hunchback of Notre Dame; Hoppers; Steamboat Willie; The Lion King 2=Simba's Pride=Lion King II; Tinker Bell
4: The Black Cauldron=Black Cauldron; The Great Mouse Detective=Great Mouse Detective; Bedknobs and Broomsticks; The Three Caballeros=Three Caballeros; Saludos Amigos; Make Mine Music; Melody Time; Fun and Fancy Free; So Dear to My Heart; The Adventures of Ichabod and Mr. Toad=Ichabod and Mr Toad; Dinosaur; The Lion King 1½; Cinderella II; Bambi II; The Jungle Book 2; Tarzan II; Brother Bear 2; Planes; Planes: Fire and Rescue=Planes Fire and Rescue; Olaf's Frozen Adventure; Zootopia 2; Haunted Mansion; Jungle Cruise; Prince of Persia; John Carter; Tomorrowland; The Lone Ranger=Lone Ranger; Alice Through the Looking Glass; Christopher Robin; Star Wars; Avengers; Black Panther; Guardians of the Galaxy; Hocus Pocus; The Santa Clause=Santa Clause; Cool Runnings; The Mighty Ducks=Mighty Ducks; Herbie; The Princess Diaries=Princess Diaries; Camp Rock; Hannah Montana; Lizzie McGuire Movie; Holes; Flubber; Honey, I Shrunk the Kids=Honey I Shrunk the Kids; Old Yeller; The Love Bug=Love Bug; Pollyanna; Swiss Family Robinson; 20,000 Leagues Under the Sea=20000 Leagues Under the Sea; Air Bud
no: Shrek=Madagascar=Kung Fu Panda=How to Train Your Dragon=Minions=Despicable Me=Sing=Trolls=Happy Feet=Cloudy with a Chance of Meatballs>A great one, but not from Disney!`);
  Q('e-superhero', 'screen', 'Name a superhero', `
1: Superman=Clark Kent; Batman=Bruce Wayne; Spider-Man=Spiderman=Peter Parker; Iron Man=Ironman=Tony Stark; Wonder Woman; Hulk=The Hulk=Incredible Hulk; Captain America
2: Thor; Black Panther; Flash=The Flash; Aquaman; Wolverine; Black Widow; Green Lantern; Hawkeye; Ant-Man=Antman; Doctor Strange=Dr Strange; Captain Marvel; Deadpool; Supergirl; Batgirl; Robin; Catwoman; Cyborg; Green Arrow; Daredevil; Star-Lord=Starlord; Groot; Scarlet Witch; Vision; Falcon; Storm; Cyclops; Beast; Professor X=Charles Xavier; Rogue; Gambit; Nightcrawler; Mr Incredible=Mr. Incredible=Bob Parr=Mister Incredible; Elastigirl=Mrs Incredible; Miles Morales; Spider-Gwen=Gwen Stacy; Shazam; Rocket Raccoon=Rocket; Shang-Chi; Ladybug=Miraculous Ladybug; Fantastic Four=The Fantastic 4
3: Winter Soldier=Bucky; War Machine; Wasp; Gamora; Drax; Nebula; Mantis; Quicksilver; Nick Fury; Punisher; Ms Marvel=Ms. Marvel=Kamala Khan; She-Hulk; Moon Knight; Blade; Ghost Rider; Silver Surfer; Mr Fantastic=Reed Richards; Invisible Woman=Invisible Girl; Human Torch; The Thing=Thing; Static Shock=Static; Blue Beetle; Hawkman; Hawkgirl; Martian Manhunter; Nightwing; Batwoman; Raven; Starfire; Beast Boy; The Atom=Atom; Firestorm; Plastic Man; Swamp Thing; Spawn; Hellboy; Invincible; Saitama=One Punch Man; All Might; Deku; Astro Boy; Captain Underpants; Mighty Mouse; Danger Mouse; Bananaman; Megamind; Dash; Violet; Frozone; Jack-Jack; Sailor Moon; Power Rangers=Power Ranger=Red Ranger; Black Adam; Booster Gold; Zatanna; Kick-Ass; Colossus; Iceman; Jean Grey=Phoenix; Jubilee; Psylocke; Kitty Pryde=Shadowcat; Harley Quinn; Cat Noir=Chat Noir; Captain Britain; Hancock; Starlight; Captain Planet; Hit-Girl; Omni-Man; Atom Eve; The Powerpuff Girls; Ben 10=Ben Ten; Spider-Woman=Jessica Drew
4: Squirrel Girl; Howard the Duck; Rom; Nova; Quasar; Sentry; Namor; Black Bolt; Medusa; Valkyrie; Sif; Heimdall; Okoye; Shuri; Wong; Kate Bishop; Yelena Belova=Yelena; America Chavez; Luke Cage; Iron Fist; Jessica Jones; Misty Knight; Elektra; Moon Girl; Devil Dinosaur; Captain Atom; Rorschach; Nite Owl; Silk Spectre; Doctor Manhattan=Dr Manhattan; Ozymandias; The Comedian=Comedian; Peacemaker; Deadshot; Black Canary; Huntress; Oracle; Spoiler; Red Hood; Damian Wayne; Jason Todd; Tim Drake; Dick Grayson; Barbara Gordon; Krypto; Superboy; Power Girl; Steel; Mera; Aqualad; Wonder Girl; Donna Troy; Kid Flash; Impulse; Mister Miracle; Big Barda; Orion; Doctor Fate; The Spectre=Spectre; The Question=Question; Blue Devil; Etrigan; Vixen; Katana; Black Lightning; Metamorpho; Elongated Man; Mary Marvel; The Tick=Tick; Mr Terrific; Wildcat; Red Tornado; Guy Gardner; John Stewart; Kyle Rayner; Hal Jordan; Sue Storm; Johnny Storm; Ben Grimm; Susan Richards; A-Train
no: Joker=Thanos=Loki=Lex Luthor=Venom=Green Goblin=Darth Vader=Voldemort=Bane=Magneto=Doctor Doom>That's a villain!; Harry Potter=Luke Skywalker=Sonic=Mario=Link=Pikachu>A hero, but not a superhero!`);
  Q('e-videogame', 'games', 'Name a video game', `
1: Minecraft; Fortnite=Fortnite Battle Royale=Lego Fortnite; Roblox; Mario=Super Mario=Super Mario Bros=Super Mario Odyssey=Mario Odyssey=Super Mario World; Pokémon=Pokemon; Call of Duty=COD=Warzone=Black Ops=Modern Warfare; FIFA=EA FC=EA Sports FC=FC 25=FC 24=FC 26=Fifa 23=Fifa 22
2: Zelda=The Legend of Zelda=Breath of the Wild=Tears of the Kingdom; Among Us; Tetris; Pac-Man=Pacman; Sonic=Sonic the Hedgehog; Grand Theft Auto=GTA=GTA 5=GTA V=GTA 6=GTA San Andreas=GTA Online; Mario Kart; Animal Crossing; Candy Crush=Candy Crush Saga; Angry Birds; Subway Surfers; Temple Run; Clash of Clans; Clash Royale; Brawl Stars; Overwatch; League of Legends=LoL; Valorant; Counter-Strike=CS:GO=CS2=CSGO=CS; Apex Legends=Apex; Genshin Impact; Rocket League; Super Smash Bros=Smash Bros=Smash; Splatoon; Kirby; Donkey Kong; Fall Guys; Stardew Valley; The Sims=Sims; Pong; Space Invaders; Doom; Halo; Skyrim=The Elder Scrolls V: Skyrim=Elder Scrolls; Fallout; Red Dead Redemption=Red Dead=RDR2; The Last of Us; God of War; Uncharted; Assassin's Creed; Just Dance; Wii Sports=Wii Sports Resort; Guitar Hero; Madden NFL=Madden; NBA 2K=2K=NBA 2k25; Mortal Kombat; Street Fighter; Tekken; Crash Bandicoot; Spyro; Rayman; Elden Ring; Dark Souls=Dark Souls 3; Cyberpunk 2077=Cyberpunk; Hogwarts Legacy; Five Nights at Freddy's=Fnaf; Rust; Ark=Ark Survival Evolved; Garry's Mod=Gmod; Lethal Company; It Takes Two; Snake; Baldur's Gate=Baldur's Gate 3=Baldurs Gate 3; F1=F1 24=F1 25=Formula 1; Dead by Daylight=DBD; Spider-Man; Sea of Thieves; No Man's Sky; Farming Simulator=Farming Simulator 25; Beat Saber; Marvel Rivals; Horizon Zero Dawn=Horizon Forbidden West; Lego Star Wars
3: Portal; Half-Life; Minesweeper; Solitaire; Mario Party; Luigi's Mansion; Metroid; Star Fox; F-Zero; Pikmin; Fire Emblem; Xenoblade; Kid Icarus; Earthbound=Mother; Final Fantasy; Dragon Quest; Kingdom Hearts; Persona; Resident Evil; Silent Hill; Metal Gear Solid=Metal Gear; Castlevania; Mega Man; Contra; Donkey Kong Country; Banjo-Kazooie; GoldenEye 007=GoldenEye; Duck Hunt; Excitebike; Punch-Out; Dig Dug; Galaga; Frogger; Q*bert=Qbert; Asteroids; Pitfall; Centipede; The Witcher=Witcher; Mass Effect; Dragon Age; Diablo; World of Warcraft=WoW; StarCraft; Warcraft; Hearthstone; Dota 2=Dota; Team Fortress 2=Team Fortress; Left 4 Dead; Borderlands; BioShock; Far Cry; Battlefield; Rainbow Six=Rainbow Six Siege=R6; Destiny; Warframe; PUBG=PlayerUnknown's Battlegrounds=Pubg mobile; Free Fire; Terraria; Don't Starve; Hollow Knight; Celeste; Cuphead; Undertale; Hades; Dead Cells; Slay the Spire; Baba Is You; Shovel Knight; Limbo; Journey; Braid; Super Meat Boy; The Binding of Isaac=Binding of Isaac; Untitled Goose Game; Goat Simulator; Human Fall Flat; Phasmophobia; Flappy Bird; Doodle Jump; Fruit Ninja; Cut the Rope; Plants vs. Zombies=Plants vs Zombies; Bejeweled; Monument Valley; Crossy Road; 2048; Wordle; Pokémon Go=Pokemon Go; Mobile Legends; Honor of Kings; DayZ; Subnautica; Hello Neighbor; Poppy Playtime; Bendy and the Ink Machine=Bendy; Gang Beasts; Stumble Guys; Balatro; The Forest=Sons of the Forest; Euro Truck Simulator=Euro Truck Simulator 2; Peak; R.E.P.O.; Helldivers=Helldivers 2; Black Myth: Wukong; Clair Obscur=Expedition 33=Clair Obscur Expedition 33; Astro Bot; Death Stranding=Death Stranding 2; Ghost of Tsushima; Bloodborne; Outlast; Little Nightmares; Hay Day; Dishonored; Lego Batman; Nintendogs; Amnesia=Amnesia The Dark Descent
4: Adventure; Zork; Myst; The Secret of Monkey Island=Monkey Island; Day of the Tentacle; Grim Fandango; Maniac Mansion; SimCity=Sim City; Civilization=Civ 6; Age of Empires; Command and Conquer=Command & Conquer; Tomb Raider; Prince of Persia; Lemmings; Worms; Pokémon Snap=Pokemon Snap; Tamagotchi; Dr. Mario=Dr Mario; Kirby's Dream Land; Yoshi's Island; Paper Mario; Wario Land; Bomberman; Altered Beast; Streets of Rage; Golden Axe; Shinobi; Phantasy Star; Sonic CD; Outrun; Pole Position; Ms. Pac-Man=Ms Pac-Man; Joust; Defender; Tempest; Missile Command; Breakout; Donkey Kong Jr; Burgertime; Tapper; Paperboy; Rampage; Gauntlet; Double Dragon; Dragon's Lair; Elite; Manic Miner; Jet Set Willy; Sensible Soccer; Championship Manager; Football Manager; Pro Evolution Soccer=PES; Gran Turismo; Forza=Forza Horizon; Need for Speed; Burnout; Mario Kart 8; Trackmania; Slither.io=Slitherio; Agar.io=Agario; Krunker; Shell Shockers; Papa's Pizzeria; Bloons Tower Defense=Bloons; Cookie Clicker; Geometry Dash; Happy Wheels; Club Penguin; Neopets; RuneScape=Old School RuneScape; Habbo; Moshi Monsters; Webkinz; Poptropica; Miniclip; Eve Online; Ultrakill
no: Xbox=PlayStation=Switch=Nintendo=Steam=Wii>That's a console or a store, not a game!; Chess=Monopoly=Poker=Uno>That's not a video game!`);
  Q('e-toy', 'games', 'Name a toy', `
1: Lego=LEGO; Teddy bear=Teddy; Doll=Baby doll; Barbie; Ball; Puzzle=Jigsaw=Jigsaw puzzle
2: Hot Wheels; Play-Doh=Playdough=Play Doh; Rubik's Cube=Rubiks Cube; Yo-yo=Yoyo; Slinky; Action figure; Toy car=Matchbox car=Car=Cars; Train set=Toy train=Train; Kite; Frisbee; Skipping rope=Jump rope; Rocking horse; Nerf gun=Nerf=Toy gun; Scooter; Spinning top=Top; Fidget spinner=Spinner; Marbles; Building blocks=Blocks=Bricks; Dollhouse=Doll house; Stuffed animal=Plush=Soft toy=Cuddly toy=Plushie=Plush toy=Stuffed bear; Rattle; Water gun=Squirt gun=Super Soaker; Bubbles=Bubble wand; Trampoline; Slime; Dominoes=Domino; Toy soldier=Army men; Lightsaber; Remote control car=RC car; Drone; Hula hoop; Pogo stick; Etch A Sketch; Furby; Tamagotchi; Beyblade; Transformers; Robot=Toy robot; Dinosaur=Toy dinosaur; Labubu; Puppet=Hand puppet; Balloon=Balloons; Bouncy ball; Fidget toy; Paw Patrol; Board game=Board games; Toy kitchen=Play kitchen; Tea set=Toy tea set; Skateboard; Truck=Toy truck=Monster truck; Swing; Squishy=Squishies; Slide=Slides
3: Jack-in-the-box; Newton's cradle; Magic 8 Ball; Stretch Armstrong; Silly Putty; Squishmallow; Funko Pop; LOL Surprise=LOL doll; Polly Pocket; Sylvanian Families=Calico Critters; My Little Pony; Care Bears; Cabbage Patch Kids; Power Rangers; Action Man; G.I. Joe=GI Joe; He-Man; Thomas the Tank Engine=Thomas; Matchbox; Meccano; K'nex=Knex; Duplo; Playmobil; Lincoln Logs; Tinkertoy; Hungry Hungry Hippos; Spirograph; Lite-Brite; View-Master; Kaleidoscope; Matryoshka=Russian doll=Nesting dolls; Space hopper; Toy sword; Hoverboard; Kendama; Rubber duck=Bath duck; Snow globe; Toy piano; Toy drum; Water balloon; Cap gun; Bop It; Simon; Operation; Tonka truck=Tonka; Brio; Ken; Bratz; Monster High; Baby Alive; Easy-Bake Oven; Mr. Potato Head=Mr Potato Head; Peg doll; Tin soldier; Pull-along toy; Magna-Tiles=Magnetic tiles; Uno; Jenga; Connect 4=Connect Four; Bucket and spade=Sand bucket=Shovel
4: Sock monkey; Hobby horse; Diabolo; Cup and ball=Ball in a cup=Bilboquet; Whirligig; Thaumatrope; Zoetrope; Praxinoscope; Jacob's ladder; Clackers=Klackers; Pogs=POG; Tazos; Troll doll; Weebles; Little People=Fisher-Price Little People; Speak and Spell=Speak & Spell; Teddy Ruxpin; Pound Puppies; Glo Worm; Rainbow Brite; Strawberry Shortcake; Beanie Babies=Beanie Baby; Tickle Me Elmo; Pet rock; Rubik's Snake; Pinwheel; Paper airplane=Paper plane; Cootie catcher=Fortune teller; Wooden railway=Wooden train; Dreidel=Dreidl; Lego Technic; Lego Duplo; Barbie Dreamhouse; Hexbug; Zhu Zhu Pets; Bakugan; Pokémon cards=Pokemon cards; Yu-Gi-Oh cards=Yu-Gi-Oh; Hatchimals; Fingerlings; Pop It=Pop-it; Stomp rocket; Mouse trap
no: Phone=Tablet=Computer=Console>Not a toy (but kids love them)!; Book=Pencil=Pen>Not really a toy!`);
  Q('e-cartoon', 'screen', 'Name a cartoon character', `
1: Mickey Mouse=Mickey; Donald Duck=Donald; Bugs Bunny=Bugs; SpongeBob SquarePants=SpongeBob=Spongebob; Tom=Tom and Jerry=Tom Cat; Jerry=Jerry Mouse; Scooby-Doo=Scooby Doo=Scooby; Peter Griffin; Eric Cartman=Cartman
2: Homer Simpson=Homer; Bart Simpson=Bart; Pikachu; Winnie the Pooh=Pooh; Peppa Pig=Peppa; Bluey; Shrek; Elsa; Olaf; Dora the Explorer=Dora; Daffy Duck=Daffy; Porky Pig=Porky; Tweety; Sylvester; Road Runner=Roadrunner; Wile E. Coyote=Wile E Coyote=Coyote; Popeye; Betty Boop; Garfield; Snoopy; Charlie Brown; Pink Panther; Fred Flintstone=Fred=Flintstones; Goofy; Pluto; Minnie Mouse=Minnie; Stitch; Simba; Nemo; Buzz Lightyear=Buzz; Woody; Patrick Star=Patrick; Squidward=Squidward Tentacles; Mr. Krabs=Mr Krabs; Plankton; Sandy Cheeks=Sandy; Naruto; Goku; Luffy; Stewie Griffin=Stewie; Brian Griffin=Brian; Kenny McCormick=Kenny; Kyle Broflovski=Kyle; Stan Marsh=Stan; Rick Sanchez=Rick; Morty Smith=Morty; Bender; Tintin; Asterix; Papa Smurf; Smurfette; The Smurfs=Smurf; Ned Flanders=Flanders; Dipper Pines=Dipper; Mabel Pines=Mabel
3: Felix the Cat; Barney Rubble; George Jetson; Yogi Bear; Top Cat; Mr. Magoo=Mr Magoo; Woody Woodpecker; Droopy; Chip and Dale=Chip=Dale; Lisa Simpson=Lisa; Marge Simpson=Marge; Maggie Simpson; Tommy Pickles=Rugrats=Tommy; Hey Arnold=Arnold; Doug; Rocko; Ren and Stimpy=Ren=Stimpy; Powerpuff Girls=Blossom=Bubbles=Buttercup; Dexter; Johnny Bravo; Courage the Cowardly Dog=Courage; Finn the Human=Finn; Jake the Dog=Jake; Gumball; Steven Universe; Ben 10; Phineas=Ferb=Phineas and Ferb; Perry the Platypus=Perry; Kim Possible; Danny Phantom; Timmy Turner; Jimmy Neutron; Aang; Katara; Zuko; Sailor Moon; Doraemon; Astro Boy; Hello Kitty; Chase; Pingu; Postman Pat; Fireman Sam; Bob the Builder=Bob; Thomas the Tank Engine=Thomas; George Pig; Ariel; Belle; Aladdin; Moana; Anna; Rapunzel; Cinderella; Snow White; Bambi; Dumbo; Baloo; Mowgli; Tarzan; Hercules; Mulan; Pocahontas; Genie; Jasmine; Maleficent; Cruella; Scar; Timon; Pumbaa; Mufasa; Nala; Tinker Bell=Tinkerbell; Peter Pan; Captain Hook; Alice; Mad Hatter; Cheshire Cat; Tigger; Eeyore; Piglet; Lightning McQueen; Mater; Sulley; Mike Wazowski; Dory; Marlin; Wall-E=WALL-E; Remy; Minions=Minion; Gru; Po; Puss in Boots; Donkey; Fiona; Hiccup; Toothless; Ash Ketchum=Ash; Totoro; Lois Griffin=Lois; Meg Griffin=Meg; Chris Griffin=Chris; Quagmire=Glenn Quagmire; Butters=Butters Stotch; Gary the Snail=Gary; Dr. Doofenshmirtz=Doofenshmirtz=Heinz Doofenshmirtz; Cosmo; Wanda; Fry=Philip J. Fry; Bingo; Marshall; Obelix; Moomin=Moomintroll; Mr. Burns=Montgomery Burns; Moe Szyslak=Moe; Mordecai; Rigby; Masha; Caillou; Arthur=Arthur Read; Max and Ruby; Angelica Pickles=Angelica; Chuckie Finster=Chuckie; Bill Cipher; Tina Belcher=Tina; Louise Belcher=Louise; Bob Belcher; He-Man; The Cat in the Hat; Ladybug=Miraculous Ladybug; Daisy Duck; Darwin Watterson=Darwin
4: Speedy Gonzales; Foghorn Leghorn; Marvin the Martian; Elmer Fudd; Yosemite Sam; Pepé Le Pew=Pepe Le Pew; Taz=Tasmanian Devil; Lola Bunny; Granny; Mighty Mouse; Underdog; Dudley Do-Right; Rocky and Bullwinkle=Bullwinkle; Snagglepuss; Huckleberry Hound; Quick Draw McGraw; Hong Kong Phooey; Scrappy-Doo=Scrappy; Shaggy; Velma; Daphne; Captain Caveman; Dick Dastardly; Muttley; Penelope Pitstop; Inspector Gadget; Dogtanian; Count Duckula; Danger Mouse; Penfold; SuperTed; Roobarb; Clangers; Bagpuss; Wallace and Gromit=Wallace=Gromit; Shaun the Sheep=Shaun; Morph; Linus; Lucy; Woodstock; Sid the Sloth=Sid; Manny; Diego; Scrat; Alex the Lion=Alex; Marty; Melman; Gloria; King Julien; Lord Farquaad; Miguel; Mirabel; Bruno; Judy Hopps; Nick Wilde; Baymax; Hiro; Ralph; Vanellope; Boo; Eve; Carl; Russell; Dug; Joy; Sadness; Chihiro; Kiki; Ponyo; Calvin; Hobbes; Dennis the Menace; Archie; Casper; Richie Rich; Little Lulu; Nermal; Odie; Jon Arbuckle; Marmaduke; Heathcliff; Fat Albert
no: Superman=Batman=Spider-Man=Iron Man>That's a superhero! (Try a cartoon.); Mario=Sonic=Link=Kirby>That's a video game character!; Elmo=Kermit=Cookie Monster=Big Bird>A puppet, not a cartoon!`);

  Q('e-colour', 'art', 'Name a colour', `
1: Red=Rauður=Raudur=Rautt=Dark red=Blood red; Blue=Blár=Blar=Blátt=Blatt=Light blue=Dark blue=Ocean blue; Green=Grænn=Graenn=Grænt=Graent=Dark green=Light green; Yellow=Gulur=Gult=Neon yellow; Orange=Blood orange; Purple=Violet=Fjólublár=Fjolublar=Light purple=Dark purple; Pink=Bleikur=Bleikt=Light pink=Baby pink=Neon pink=Bubblegum pink
2: Black=Svartur=Svart; White=Hvítur=Hvitur=Hvítt=Hvitt=Off white; Brown=Brúnn=Brunn=Brúnt=Brunt; Grey=Gray=Grár=Grar=Grátt=Gratt=Light gray=Dark gray=Light grey=Dark grey; Turquoise; Gold; Silver; Beige; Navy=Navy blue; Maroon; Cyan; Magenta; Lime=Lime green; Indigo; Teal; Cream; Peach; Lavender; Mint=Mint green; Aqua=Aquamarine; Burgundy; Coral; Olive=Olive green; Tan; Khaki
3: Crimson; Scarlet; Lilac; Mauve; Fuchsia; Salmon; Amber; Ivory; Charcoal; Bronze; Copper; Rose; Ruby; Emerald; Sapphire; Cobalt; Azure; Sky blue; Baby blue; Royal blue; Rust; Mustard; Lemon; Plum; Taupe; Ochre=Ocher; Sienna; Umber; Sepia; Chartreuse; Vermilion; Cerulean; Periwinkle; Puce; Cerise; Tangerine; Saffron; Jade; Sage; Forest green; Hunter green; Racing green; Bottle green; Rose gold
4: Ecru; Fawn; Mahogany; Auburn; Chestnut; Russet; Carmine; Viridian; Ultramarine; Prussian blue; Cornflower blue; Powder blue; Eggshell; Alabaster; Bone; Linen; Champagne; Platinum; Pewter; Slate; Gunmetal; Onyx; Jet black=Jet; Ebony; Sable; Obsidian; Thistle; Orchid; Heliotrope; Amethyst; Magnolia; Blush; Rosewood; Terracotta; Burnt sienna; Burnt orange; Marigold; Goldenrod; Citrine; Celadon; Verdigris; Seafoam=Sea foam; Jungle green; Kelly green; Pistachio; Avocado; Lapis; Aubergine; Mulberry; Wine; Claret; Oxblood; Raspberry; Cherry; Hot pink; Neon green; Electric blue; Midnight blue; Steel blue; Slate grey; Dove grey; Battleship grey; Ash; Smoke
no: Rainbow=Colour=Color=Multicolour>Name one actual colour!
strip: colou?r$`);
  Q('e-shape', 'science', 'Name a shape', `
1: Circle; Square; Triangle=Right triangle=Equilateral triangle=Isosceles triangle; Rectangle; Star; Heart
2: Oval; Diamond=Rhombus; Pentagon; Hexagon; Octagon; Cube; Sphere=Ball; Cylinder; Cone; Pyramid; Crescent=Moon=Half moon; Cross; Arrow; Trapezoid=Trapezium; Parallelogram; Kite; Semicircle=Half circle; Ellipse; Spiral; Zigzag
3: Heptagon; Nonagon; Decagon; Dodecagon; Prism=Triangular prism=Hexagonal prism; Cuboid=Box=Rectangular prism; Torus=Donut; Hemisphere; Tetrahedron; Octahedron; Dodecahedron; Icosahedron; Polygon; Quadrilateral; Ring=Annulus; Sector; Segment; Lens; Pentagram; Hexagram=Star of David; Octagram; Helix; Teardrop; Egg shape=Ovoid=Egg; Cloud
4: Reuleaux triangle; Möbius strip=Mobius strip; Klein bottle; Hypercube=Tesseract; Cuboctahedron; Truncated icosahedron; Ellipsoid; Paraboloid; Hyperboloid; Hendecagon; Tridecagon; Chiliagon; Myriagon; Gnomon; Lozenge; Rhomboid; Deltoid=Dart; Superellipse; Squircle; Cardioid; Lemniscate=Infinity; Pentomino; Hexomino; Tetromino; Catenary; Astroid; Cycloid; Epicycloid; Hypocycloid; Rhombicuboctahedron; Icosidodecahedron; Rhombic dodecahedron; Trapezohedron; Antiprism; Bipyramid; Frustum
no: Pi=Angle=Line=Dot=Point>Maths, but not a shape!`);
  Q('e-clothes', 'mix', 'Name an item of clothing', `
1: T-shirt=Tee=Shirt=Long sleeve; Jeans; Shoes; Socks=Wool socks; Jacket=Winter jacket; Dress; Trousers=Pants; Sweatshirt
2: Shorts; Skirt; Sweater=Jumper=Pullover=Wool sweater; Coat=Winter coat; Hoodie; Boots; Scarf; Gloves; Underwear=Boxers=Panties=Boxer shorts=Boxer; Pyjamas=Pajamas=PJs; Belt; Tie=Necktie; Suit; Blouse; Cap; Hat; Sandals; Sneakers=Trainers=Tennis shoes; Leggings; Swimsuit=Swimming costume=Bikini=Swim trunks=Bathing suit; Vest=Waistcoat; Tracksuit=Sweatpants=Joggers=Track pants; Cardigan; Raincoat; Uniform; Apron; Tights=Stockings; Flip-flops; Slippers; Overalls=Dungarees; Poncho; Cape=Cloak; Bra=Sports bra; Tank top; Swimming trunks=Swimming shorts; Crop top; Turtleneck=Polo neck; Snowsuit; Sweater vest; Headband; Top
3: Blazer; Polo shirt=Polo; Parka; Anorak; Bow tie=Bowtie; Braces=Suspenders; Jumpsuit; Onesie; Dressing gown=Robe=Bathrobe=Housecoat; Tuxedo; Gown=Ball gown; Tunic; Shawl; Bandana; Cravat; Duffle coat; Trench coat; Windbreaker; Fleece; Gilet=Body warmer; Leg warmers; Wellies=Wellington boots=Rain boots; Clogs; Moccasins; Loafers; High heels=Heels=Stilettos; Espadrilles; Crocs; Ugg boots=Uggs; Kilt; Sari; Kimono; Hanbok; Lopapeysa=Icelandic sweater=Lopi sweater; Beanie; Balaclava; Mittens=Mitts; Earmuffs; Denim jacket=Jeans jacket; Bomber jacket; Leather jacket; Puffer jacket=Puffer; Cargo pants; Chinos; Capri pants; Culottes; Undershirt; Long johns
4: Lederhosen; Dirndl; Cheongsam=Qipao; Dashiki; Kaftan=Caftan; Toga; Tabard; Doublet; Jerkin; Bodice; Corset; Petticoat; Cummerbund; Spats; Gaiters; Salopettes; Bodysuit; Leotard; Tutu; Sarong; Dhoti; Lungi; Salwar kameez; Kurta; Thobe; Abaya; Serape; Gaucho pants; Bloomers; Pinafore; Smock; Jodhpurs; Plus fours; Knickerbockers; Breeches; Pantaloons; Harem pants; Palazzo pants; Zoot suit; Boiler suit; Cagoule; Sou'wester; Frock coat; Tailcoat=Tails; Morning suit; Smoking jacket
no: Wardrobe=Closet=Drawer>That's where clothes live. Name the clothes!; Bag=Handbag=Backpack=Wallet>An accessory, but not clothing!`);
  Q('e-room', 'mix', 'Name a room in a house (or a part of one)', `
1: Kitchen=Eldhús=Eldhus; Bedroom=Svefnherbergi; Bathroom=Restroom=Baðherbergi=Badherbergi; Living room=Lounge=Sitting room=Family room=Front room=Stofa; Garage=Bílskúr=Bilskur; Toilet=Loo=WC=Lavatory=Washroom
2: Dining room; Hallway=Hall=Corridor=Entrance hall=Forstofa=Gangur=Entrance; Attic=Loft=Háaloft=Haaloft; Basement=Cellar=Kjallari; Study=Office=Home office=Office room; Nursery; Playroom; Utility room=Laundry room=Laundry=Þvottahús=Thvottahus; Porch; Conservatory=Sunroom; Balcony=Svalir; Garden=Yard=Backyard; Guest room=Spare room=Guest bedroom; Pantry=Larder; Staircase=Stairs=Landing; Cupboard=Closet; Terrace=Patio; Shed; Walk-in closet=Dressing room; Cloakroom; Mudroom=Boot room; En suite=Ensuite; Library; Games room=Game room=Gaming room; Cinema room=Home cinema=Media room=Movie theater=Home theater=Cinema=TV room=Movie room; Gym=Home gym; Sauna; Den
3: Ballroom; Drawing room; Parlour=Parlor; Scullery; Vestibule; Foyer=Lobby; Box room=Boxroom; Storage room=Storeroom=Storage=Geymsla; Wine cellar; Panic room; Music room; Gallery; Billiard room=Snooker room; Orangery; Powder room=Half bath; Wet room; Master bedroom; Kids' room=Children's room=Barnaherbergi=Kids bedroom; Summerhouse; Greenhouse; Workshop; Carport; Driveway; Chimney; Roof; Veranda=Verandah; Loggia; Swimming pool=Pool; Deck; Boiler room
4: Solar; Great hall; Buttery; Still room; Withdrawing room; Antechamber=Anteroom; Boudoir; Salon; Smoking room; Gun room; Servants' quarters; Mezzanine; Cupola; Turret; Dungeon; Crypt; Priest hole; Secret room; Spence; Lumber room; Morning room; Breakfast room; Sewing room; Trophy room; Tea room; Herb garden; Orchard; Pergola; Gazebo
no: House=Home=Flat=Apartment>That's the whole place. Name a room!; Table=Bed=Sofa>That's furniture, not a room!`);
  Q('e-furniture', 'mix', 'Name a piece of furniture', `
1: Chair=Stóll=Stoll=Dining chair=Lounge chair; Table=Borð=Bord=Kitchen table=Picnic table; Bed=Rúm=Rum; Sofa=Couch=Settee=Sófi=Sofi; Desk=Skrifborð=Skrifbord; Wardrobe=Fataskápur=Fataskapur
2: Shelf=Bookshelf=Bookcase=Hilla=Shelves=Bookshelves; Stool; Armchair; Cupboard=Cabinet=Closet=Kitchen cabinet; Chest of drawers=Dresser=Drawers=Kommóða=Kommoda; Bench; Bedside table=Nightstand=Night table; Coffee table=Couch table; Mirror; Bunk bed; Cot=Crib; Rocking chair; TV stand=TV unit=TV table; Sideboard=Buffet; Footstool=Ottoman=Pouffe=Pouf; Beanbag=Bean bag; Hammock; Mattress
3: Dining table; Futon; Divan; Chaise longue; Recliner; Loveseat=Love seat; Sofa bed; Daybed; Four-poster bed=Four-poster; Headboard; Dressing table=Vanity; Console table; Coat stand=Coat rack=Hat stand=Hall stand; Umbrella stand; Bar stool; High chair; Deckchair=Deck chair; Sun lounger=Lounger; Bureau; Credenza; Armoire; Trunk=Chest=Blanket box=Toy box; Hutch; Lectern; Pew; Throne; Chesterfield; Wing chair=Wingback; Tallboy; Highboy; Lowboy; Whatnot; Étagère=Etagere; Shoe rack; Cradle
4: Settle; Chiffonier; Escritoire; Commode; Tabouret; Fainting couch; Murphy bed=Wall bed; Canopy bed; Sleigh bed; Trundle bed=Trundle; Papasan; Butterfly chair; Eames chair; Barcelona chair; Windsor chair; Ladder-back chair; Morris chair; Adirondack chair; Club chair; Tub chair; Barrel chair; Egg chair; Swivel chair=Office chair; Gaming chair; Director's chair; Camp chair=Folding chair; Rocker; Glider; Banquette; Window seat; Hassock; Secretaire=Secretary desk; Roll-top desk; Davenport; Pedestal table; Gateleg table; Trestle table; Drop-leaf table; Side table=End table; Nesting tables; Pier table; Writing desk; Washstand; Dumbwaiter; Lazy Susan; Hall tree; Curio cabinet; China cabinet; Display cabinet; Filing cabinet
no: Lamp=Rug=Carpet=Curtains=TV=Computer>Not furniture!`);
  Q('e-job', 'mix', 'Name a job', `
1: Teacher=Kennari=Substitute teacher=Kindergarten teacher; Doctor=Læknir=Laeknir; Nurse; Police officer=Policeman=Policewoman=Cop=Police=Lögga=Logga; Firefighter=Fireman=Firewoman; Engineer; Farmer=Bóndi=Bondi; Athlete
2: Lawyer; Dentist; Chef=Cook; Pilot; Driver=Bus driver=Taxi driver=Truck driver=Uber driver=Cab driver; Builder=Construction worker=Construction; Plumber; Electrician; Carpenter=Joiner; Mechanic; Scientist; Artist; Actor=Actress; Singer=Rapper; Musician; Writer=Author; Journalist; Soldier=Army; Waiter=Waitress=Server; Hairdresser=Barber=Hair stylist; Vet=Veterinarian; Cashier; Baker; Butcher; Fisherman=Fisher=Sjómaður=Sjomadur; Footballer=Football player=Soccer player; Programmer=Software developer=Developer=Coder=Software engineer=Computer programmer=Web developer=Game developer; Accountant; Pharmacist; Postman=Mail carrier=Postie=Postwoman=Mailman=Postal worker; Cleaner=Janitor=Maid; Photographer; Designer=Graphic designer=Interior designer; Architect; Judge; Politician; Astronaut; YouTuber=Content creator=Influencer; Streamer=Twitch streamer; Principal=Headteacher; Security guard=Security=Bouncer; CEO=Boss; Businessman=Businesswoman; Real estate agent=Estate agent=Realtor; Garbage man=Garbage collector=Bin man; Painter=House painter; Babysitter=Nanny; Basketball player; Personal trainer=Trainer
3: Surgeon=Plastic surgeon; Paramedic; Librarian; Secretary; Receptionist; Manager; Salesperson=Sales assistant=Shop assistant=Salesman; Banker; Dancer; Lifeguard; Coach; Referee; Zookeeper; Gardener; Florist; Tailor=Seamstress; Jeweller=Jeweler; Welder; Blacksmith; Miner; Sailor; Captain; Lighthouse keeper; Translator=Interpreter; Detective; Spy; Priest=Vicar=Pastor; Monk; Diplomat; Ambassador; Economist; Physicist; Chemist; Biologist; Mathematician; Professor; Psychologist; Therapist; Physiotherapist=Physical therapist; Optician; Midwife; Air traffic controller; Flight attendant=Air hostess=Steward=Stewardess; Train driver; Courier=Delivery driver; Stuntman=Stunt performer; Magician; Clown; Comedian; DJ; Model; Barista; Bartender=Barman=Barmaid; President; Prime minister; King=Queen; Social worker; Mayor; Shopkeeper=Shop owner; Data scientist; Director=Film director; Historian; Geologist; Landlord; Ambulance driver; Editor; Zoologist
4: Cobbler; Cooper; Wheelwright; Fletcher; Thatcher; Chimney sweep; Milkman; Town crier; Locksmith; Glazier; Stonemason=Mason; Bricklayer; Plasterer; Roofer; Tiler; Decorator=Painter and decorator; Upholsterer; Taxidermist; Undertaker=Funeral director; Auctioneer; Pawnbroker; Surveyor; Cartographer; Archaeologist; Palaeontologist=Paleontologist; Volcanologist; Meteorologist=Weatherman; Oceanographer; Marine biologist; Astronomer; Beekeeper; Shepherd; Cowboy; Lumberjack; Forester; Park ranger=Ranger; Gamekeeper; Falconer; Jockey; Groom; Farrier; Saddler; Candlestick maker; Butler; Valet; Chauffeur; Concierge; Bellboy=Bellhop; Porter; Doorman; Usher; Projectionist; Ticket collector; Tram driver; Ferryman; Gondolier; Mahout; Snake charmer; Fire-eater; Acrobat; Juggler; Ringmaster; Puppeteer; Ventriloquist; Mime; Busker=Street performer; Mascot; Cheerleader; Tour guide; Fishmonger; Greengrocer; Grocer; Newsagent; Ironmonger; Haberdasher; Draper; Milliner; Tinsmith; Tanner; Weaver; Potter; Glassblower
no: Student=Pupil=Child=Kid>That's school, not a job!; Unemployed=Retired=Nothing>That's not a job!`);
  Q('e-subject', 'mix', 'Name a school subject', `
1: Maths=Math=Mathematics=Stærðfræði=Staerdfraedi=Math class; English=Enska=Language arts; Science=Náttúrufræði=Natturufraedi=Natural science; History=Saga=World history; Geography=Landafræði=Landafraedi; PE=Physical education=Gym=Sports=Íþróttir=Ithrottir; Art=Myndmennt=Art class
2: Music=Tónmennt=Tonmennt; Biology=Líffræði=Liffraedi; Chemistry=Efnafræði=Efnafraedi; Physics=Eðlisfræði=Edlisfraedi; French=Franska; Spanish=Spænska=Spaenska; German=Þýska=Thyska; Drama=Theatre=Theater; Computing=ICT=Computer science=Computer studies=Upplýsingatækni=Upplysingataekni=IT=Computers=Technology; Religious education=RE=Religion; Design and technology=DT=Woodwork=Smíði=Smidi=Woodshop=Shop=Arts and crafts=Crafts=Design; Home economics=Food technology=Cooking=Heimilisfræði=Heimilisfraedi; Icelandic=Íslenska=Islenska; Danish=Danska; Languages=Foreign languages
3: Latin; Economics=Economy; Psychology; Sociology; Philosophy; Politics; Business studies=Business; Media studies=Media; Textiles=Sewing=Textílmennt=Textilmennt; Metalwork; Health education=PSHE=Health; Citizenship; Statistics; Algebra; Geometry; Calculus; Literature=English literature; Grammar; Spelling; Handwriting=Penmanship; Reading; Writing; Social studies=Samfélagsfræði=Samfelagsfraedi=Social science; Civics=Government; Law; Accounting; Astronomy; Geology; Earth science; Environmental science; Mandarin=Chinese; Italian; Japanese; Arabic; Russian; Greek; Swedish; Norwegian; Dutch; Portuguese; Hindi; Irish; Welsh; Sign language; Dance; Photography; Graphic design; Engineering; Electronics; Robotics; Coding=Programming; Ethics; Theology; Archaeology; Anthropology; Classics; Life skills=Lífsleikni=Lifsleikni; Swimming=Sund; Choir; Band
4: Rhetoric; Logic; Epistemology; Linguistics; Phonics; Etymology; Cartography; Meteorology; Oceanography; Ecology; Genetics; Botany; Zoology; Anatomy; Physiology; Pharmacology; Nutrition; Agriculture; Horticulture; Forestry; Veterinary science; Aeronautics; Navigation; Seamanship; Bookkeeping=Book-keeping; Typing=Keyboarding; Shorthand; Calligraphy; Elocution; Needlework; Domestic science; Animal husbandry; Mechanics; Technical drawing=Drafting
no: Recess=Break=Lunch=Homework=Detention>Part of school, but not a subject!; Teacher=Classroom=Exam=Test>Not a subject!
strip: class$`);
  Q('e-vehicle', 'mix', 'Name a vehicle', `
1: Car=Electric car=Sedan; Bus; Train; Plane=Aeroplane=Airplane=Private jet=Jet; Bike=Bicycle=Mountain bike=Electric bike; Boat=Ship=Speedboat; Truck=Lorry=Semi truck
2: Motorbike=Motorcycle; Helicopter; Taxi=Cab; Tractor; Scooter=Electric scooter=Kick scooter; Tram=Streetcar; Van; Ambulance; Fire engine=Fire truck; Police car; Rocket=Spaceship; Submarine; Ferry; Subway=Metro=Tube=Underground; Skateboard; Jeep; Limousine=Limo; Bulldozer; Digger=Excavator; Hot air balloon=Balloon; Jet ski; Sleigh=Sled; Canoe; Kayak; Cable car=Gondola; Camper van=RV=Caravan=Motorhome=Camper; Pickup truck=Pickup; Sports car; Race car=Racing car=Formula 1 car; Go-kart=Kart; Monster truck; Moped=Vespa; Yacht; Sailboat=Sailing boat; Cruise ship; Minivan; Rollerblades=Roller skates; Dirt bike=Motocross bike; Fighter jet; Lawn mower=Riding mower; Bullet train=High-speed train; Trailer
3: Rickshaw; Tuk-tuk=Tuk tuk; Convertible; SUV; Golf cart; Hovercraft; Monorail; Airship=Zeppelin=Blimp; Glider; Steamroller=Road roller; Dump truck=Dumper; Cement mixer=Concrete mixer; Tank; Jetpack; Unicycle; Tandem; Carriage=Horse and cart=Wagon=Cart=Horse carriage; Chariot; Stagecoach; Space shuttle; Lunar rover=Moon buggy; Crane; Forklift; Quad bike=ATV=Quad=Four wheeler; Snowmobile=Skidoo; Segway; Hoverboard; Wheelchair; Oil tanker
4: Penny-farthing; Velocipede; Hansom cab; Sedan chair; Palanquin; Toboggan; Bobsleigh; Dog sled=Dogsled; Maglev; Funicular; Pedalo; Dune buggy; Hearse; Milk float; Street sweeper; Garbage truck=Bin lorry=Rubbish truck; Snowplough=Snow plough; Gritter; Tow truck=Breakdown truck; Cherry picker; Combine harvester=Combine; Ice cream van=Ice cream truck; Food truck; Double-decker=Double-decker bus; Trolleybus; Minibus; Coach; School bus; Trike=Tricycle; Cyclo; Lunar module; Mars rover; Zamboni
no: Road=Runway=Track=Rail=Garage>That's where it goes or lives. Name the vehicle!; Horse=Camel=Elephant=Donkey>An animal you can ride, but not a vehicle!`);
  Q('e-body', 'science', 'Name a part of the body', `
1: Head=Höfuð=Hofud; Arm=Handleggur=Upper arm; Leg=Leggur; Hand=Hönd=Hond; Foot=Feet=Fótur=Fotur; Eye=Auga; Nose=Nef
2: Mouth=Munnur; Ear=Eyra; Finger=Fingur=Index finger=Middle finger=Ring finger=Pinky=Pinky finger=Pinkie=Little finger; Toe=Big toe=Pinky toe; Knee=Hné=Hne; Elbow; Shoulder; Neck=Háls=Hals; Back=Bak=Lower back; Stomach=Tummy=Belly=Magi; Chest; Hair=Hár=Har; Tooth=Teeth=Tönn=Tonn; Tongue; Heart=Hjarta; Brain; Skin=Húð=Hud; Face; Lips=Lip; Thumb; Wrist; Ankle; Hip; Heel; Chin; Cheek; Forehead; Eyebrow; Eyelash; Waist; Bottom=Bum=Butt=Buttocks; Forearm=Lower arm; Torso=Trunk; Beard; Mustache=Moustache
3: Lungs=Lung; Liver; Kidney; Bone; Muscle; Spine=Backbone; Rib=Ribs; Skull; Palm; Knuckle; Fingernail=Nail; Toenail; Armpit; Calf; Thigh; Shin; Navel=Belly button; Throat; Nostril; Eyelid; Pupil; Iris; Eyeball; Jaw; Temple; Sole; Instep; Arch; Intestine=Bowel=Gut=Intestines; Bladder; Vein; Artery; Earlobe; Scalp; Nape; Nerves=Nerve; Spinal cord
4: Uvula; Tonsils=Tonsil; Appendix; Spleen; Pancreas; Gall bladder=Gallbladder; Oesophagus=Esophagus=Gullet; Windpipe=Trachea; Larynx=Voice box; Diaphragm; Sternum=Breastbone; Clavicle=Collarbone; Scapula=Shoulder blade; Humerus; Radius; Ulna; Femur=Thighbone; Tibia; Fibula; Patella=Kneecap; Pelvis; Coccyx=Tailbone; Mandible; Cranium; Retina; Cornea; Lens; Eardrum; Cochlea; Achilles tendon=Achilles; Hamstring; Biceps=Bicep; Triceps=Tricep; Quadriceps=Quads; Glutes; Abs=Abdominals; Pecs=Pectorals; Lats; Deltoid; Philtrum; Septum; Funny bone; Adam's apple; Cuticle; Carpals; Tarsals; Metacarpals; Metatarsals; Phalanges; Vertebra=Vertebrae; Sacrum; Hyoid; Stirrup; Anvil; Hammer; Thyroid; Adrenal gland; Pituitary gland; Hypothalamus; Cerebellum; Cerebrum; Aorta; Ventricle; Atrium; Bronchi; Alveoli; Duodenum; Colon; Rectum; Ureter
no: Hat=Shoe=Glasses=Watch>You wear it, but it isn't part of you!; Body>That's all of it! Name a part.`);
  Q('e-weather', 'nature', 'Name a kind of weather', `
1: Rain=Rigning=Raining=Heavy rain=Light rain=Pouring; Snow=Snjór=Snjor=Snjókoma=Snowing; Sun=Sunny=Sunshine=Sól=Sol; Wind=Windy=Vindur; Cloud=Cloudy=Skýjað=Skyjad=Partly cloudy; Storm=Stormur; Fog=Foggy=Mist=Þoka=Thoka
2: Thunder; Lightning; Hail=Hagl=Haglél=Haglel; Thunderstorm; Rainbow; Drizzle; Frost; Ice=Icy; Heatwave=Heat; Blizzard; Hurricane; Tornado; Sleet=Slydda; Breeze; Overcast; Shower=Showers; Flood=Flooding; Drought; Cyclone=Typhoon; Gale=Rok; Hot=Warm; Cold=Chilly=Freezing; Tropical storm; Dry
3: Haze=Hazy; Smog; Dew; Squall; Whirlwind; Monsoon; Sandstorm=Dust storm; Black ice; Freezing rain; Snowstorm; Cold snap; Cloudburst; Downpour=Rainstorm; Deluge; Mizzle; Gust=Gusts; Tempest; Waterspout; Hailstorm; Wind chill; Humidity=Humid; Muggy; Sunshower; Northern lights=Aurora=Aurora borealis=Norðurljós=Nordurljos; Clear skies=Clear=Clear sky; Mild; Slush; Acid rain
4: Haboob; Derecho; Microburst; Graupel; Virga; Diamond dust; Rime; Hoar frost; Glaze; Ball lightning; Sun dog=Parhelion; Halo; Fogbow; Inversion; Katabatic wind; Föhn=Foehn=Chinook; Mistral; Sirocco; Khamsin; Harmattan; Santa Ana; Nor'easter=Nor easter=Northeaster; Bora; Zephyr; Doldrums; Polar vortex; Atmospheric river; El Niño=El Nino; La Niña=La Nina; Bomb cyclone; Snow squall; Thundersnow; Flash flood; Heat dome; Cold front; Warm front; Low pressure=Depression; High pressure=Anticyclone; Jet stream; Trade winds; Roaring forties; Williwaw; Simoom; Levanter; Tramontane; Gregale; Meltemi; Pampero; Zonda; Haar; Sea fret=Fret; Scotch mist; Pea souper; Dust devil; Funnel cloud; Supercell; Mesocyclone
no: Climate=Weather=Season>Too general! Name a kind of weather.; Summer=Winter=Spring=Autumn=Fall>That's a season! What is the weather like?`);
  Q('e-language', 'mix', 'Name a language', `
1: English; Spanish; French; German=Swiss German; Chinese=Mandarin=Mandarin Chinese; Italian; Japanese
2: Russian; Portuguese; Arabic; Hindi; Korean; Dutch=Flemish; Swedish; Norwegian; Danish; Icelandic; Finnish; Polish; Greek; Turkish; Latin; Cantonese; Hebrew; Swahili; Bengali; Urdu; Vietnamese; Thai
3: Irish=Gaelic; Scottish Gaelic; Welsh; Czech; Hungarian; Romanian; Ukrainian; Persian=Farsi; Indonesian; Malay; Tagalog=Filipino; Punjabi; Tamil; Telugu; Marathi; Gujarati; Afrikaans; Zulu; Xhosa; Yoruba; Hausa; Igbo; Amharic; Somali; Esperanto; Sanskrit; Ancient Greek; Faroese; Greenlandic; Sami=Saami; Estonian; Latvian; Lithuanian; Serbian=Serbo-Croatian; Croatian; Bosnian; Bulgarian; Slovak; Slovenian; Macedonian; Albanian; Maltese; Catalan; Basque; Galician; Breton; Cornish; Manx; Scots; Yiddish; Mongolian; Kazakh; Uzbek; Pashto; Kurdish; Nepali; Burmese; Khmer; Lao; Sinhala; Tibetan; Maori; Hawaiian; Samoan; Tongan; Fijian; Sign language=BSL=ASL; Klingon; Elvish=Sindarin=Quenya; Dothraki; Na'vi=Navi; Haitian Creole=Creole; American Sign Language; Belarusian=Belarussian
4: Tok Pisin; Quechua; Guarani; Nahuatl; Navajo; Cherokee; Inuktitut; Aymara; Mapudungun; Wolof; Fula=Fulani; Shona; Sesotho; Setswana=Tswana; Kinyarwanda; Lingala; Kikuyu; Malagasy; Tigrinya; Oromo; Berber=Tamazight; Coptic; Aramaic; Akkadian; Sumerian; Old Norse=Norse; Old English; Middle English; Gothic; Proto-Indo-European; Hittite; Etruscan; Phoenician; Pali; Avestan; Ladino; Romani; Luxembourgish; Frisian; Sorbian; Walloon; Occitan; Corsican; Sardinian; Sicilian; Neapolitan; Venetian; Romansh; Tatar; Bashkir; Chechen; Ossetian; Abkhaz; Georgian; Armenian; Azerbaijani=Azeri; Turkmen; Kyrgyz; Tajik; Uyghur; Manchu; Yakut=Sakha; Ainu; Okinawan; Hmong; Javanese; Sundanese; Balinese; Cebuano; Ilocano; Chamorro; Tahitian; Marshallese; Pig Latin; Papiamento=Papiamentu; Icelandic Sign Language
no: Python=Java=JavaScript=Scratch=HTML>That's a language for computers! Try a human one.
strip: language$`);
  Q('e-holiday', 'history', 'Name a holiday or a celebration', `
1: Christmas=Xmas=Jól=Jol=Yule=Christmas Eve=Christmas Day; Easter=Páskar=Paskar; Halloween; Birthday; New Year=New Year's Eve=New Year's Day=Gamlárskvöld=Gamlarskvold; Thanksgiving; Valentine's Day=Valentines Day=Valentines
2: Diwali; Hanukkah=Chanukah=Hannukah; Eid=Eid al-Fitr=Eid al-Adha; Ramadan; Mother's Day=Mothers Day; Father's Day=Fathers Day; Independence Day=4th of July=Fourth of July; Bonfire Night=Guy Fawkes Night=Guy Fawkes; Chinese New Year=Lunar New Year; Boxing Day; Carnival; Wedding; Graduation; Pancake Day=Shrove Tuesday; April Fools' Day=April Fools=April Fool's Day; St Patrick's Day=Saint Patrick's Day; Holi; Passover; Labour Day=Labor Day=May Day; Memorial Day; Veterans Day; Remembrance Day; Martin Luther King Day=MLK Day; Presidents' Day; Black Friday; Mardi Gras; Midsummer; Epiphany=Three Kings Day; 17 June=National Day of Iceland=Icelandic National Day=Seventeenth of June=17th of June=Icelandic Independence Day; Sumardagurinn fyrsti=First day of summer; Pride=Gay Pride=Pride Month; Oktoberfest; Anniversary=Wedding anniversary
3: Day of the Dead=Día de los Muertos=Dia de los Muertos; Cinco de Mayo; Bastille Day; Walpurgis Night; Hogmanay; Burns Night; Pentecost=Whitsun; Ascension Day; Good Friday; Palm Sunday; Ash Wednesday=Öskudagur=Oskudagur; Advent; Lent; Sukkot; Rosh Hashanah; Yom Kippur; Purim; Vesak=Buddha's birthday; Songkran; Loy Krathong; Obon; Tanabata; Setsubun; Hanami=Cherry blossom festival; Golden Week; Mid-Autumn Festival=Moon Festival; Dragon Boat Festival; Qingming=Tomb Sweeping Day; Lantern Festival; Onam; Pongal; Raksha Bandhan; Navratri; Dussehra=Dasara; Ganesh Chaturthi; Lohri; Baisakhi; Nowruz=Persian New Year; Kwanzaa; Juneteenth; Groundhog Day; Earth Day; Arbor Day; Pi Day; Star Wars Day=May the Fourth=May the 4th; International Women's Day=Women's Day; Anzac Day; Australia Day; Waitangi Day; Canada Day; Victoria Day; St George's Day; St Andrew's Day; St David's Day; Columbus Day; Winter solstice; Summer solstice; Baptism=Christening
4: Bolludagur=Bun Day; Sprengidagur; Sjómannadagur=Sjomannadagur=Seamen's Day; Þorrablót=Thorrablot; Þrettándinn=Threttandinn; Bóndadagur=Bondadagur; Konudagur; Verslunarmannahelgi=Merchants' weekend; Menningarnótt=Menningarnott=Culture Night; Þjóðhátíð=Thjodhatid; Jónsmessa=Jonsmessa; Tu BiShvat; Lag BaOmer; Shavuot; Simchat Torah; Sinterklaas; St Nicholas Day; St Lucia Day=Lucia=St Lucia=Saint Lucia=Santa Lucia; Kekri; Juhannus; Vappu; Constitution Day=Syttende Mai=17 May; Flag Day; Bank holiday=Bank Holiday; Whit Monday; Corpus Christi; Assumption; All Saints' Day; All Souls' Day; Reformation Day; Candlemas; Shrovetide; Maundy Thursday; Holy Saturday; Easter Monday; Easter Sunday; Grandparents' Day; Teachers' Day; Children's Day; Talk Like a Pirate Day; Towel Day; Tau Day; World Book Day; Red Nose Day; Poppy Day; Armistice Day; D-Day; VE Day; Trafalgar Day; Festivus
no: Summer holiday=Holiday=Vacation=Weekend=Sunday>Too general! Name a specific one.`);
  Q('e-instrument', 'music', 'Name a musical instrument', `
1: Piano=Grand piano=Electric piano; Guitar=Acoustic guitar=Electric guitar=Classical guitar; Drums=Drum=Drum kit=Drum set; Violin=Fiddle; Flute; Trumpet; Saxophone=Sax=Alto saxophone=Tenor saxophone
2: Clarinet; Harp; Cello; Trombone; Tuba; Accordion; Harmonica=Mouth organ; Recorder; Keyboard=Synthesizer=Synth; Organ=Pipe organ=Church organ; Bagpipes=Bagpipe; Banjo; Ukulele; Xylophone; Triangle=Triangel; Tambourine; Oboe; Bassoon; French horn=Horn; Piccolo; Double bass=Bass=Contrabass; Viola; Bass guitar=Electric bass; Cymbals=Cymbal; Bongos=Bongo; Maracas=Maraca; Bell=Bells
3: Harpsichord; Didgeridoo; Kazoo; Whistle=Tin whistle=Penny whistle; Panpipes=Pan pipes=Pan flute; Ocarina; Sitar; Marimba; Vibraphone=Vibes; Glockenspiel; Celesta; Timpani=Kettledrum; Theremin; Mandolin; Lute; Lyre; Zither; Balalaika; Cowbell; Castanets; Snare drum; Bass drum; Steel drums=Steel pan=Steelpan; Congas=Conga; Djembe; Tabla; Bodhrán=Bodhran; Cajón=Cajon; Euphonium; Cornet; Flugelhorn; Bugle; Sousaphone; Cor anglais=English horn; Contrabassoon; Bass clarinet; Concertina; Melodica; Hurdy-gurdy; Dulcimer; Autoharp; Mellotron; Gong; Tubular bells=Chimes; Wood block; Claves; Guiro; Shaker; Rainstick; Hi-hat; Vuvuzela; Wind chimes
4: Koto; Erhu; Oud; Bouzouki; Shamisen; Pipa; Guzheng; Kora; Clavichord; Theorbo; Cittern; Charango; Cuatro; Dobro; Pedal steel; Sarod; Veena=Vina; Tanpura; Santoor; Kantele; Nyckelharpa; Hardanger fiddle; Langspil; Rebab; Kemenche; Saz=Baglama; Shakuhachi; Sheng; Dizi; Duduk; Zurna; Ney; Kaval; Gaida; Uilleann pipes; Northumbrian pipes; Serpent; Sackbut; Shawm; Crumhorn; Cornett; Rackett; Ophicleide; Glass harmonica; Ondes Martenot; Stylophone; Omnichord; Hang drum=Hang=Handpan; Udu; Talking drum; Ektara; Sarangi; Esraj; Dilruba; Setar; Kamancheh; Daf; Tombak; Darbuka=Doumbek; Riq; Qanun; Rubab; Dombra; Komuz; Morin khuur=Horsehead fiddle; Khomus; Balafon; Mbira=Thumb piano; Kalimba; Berimbau; Cuíca=Cuica; Pandeiro; Surdo; Agogô=Agogo; Quena; Zampoña=Zampona; Bandoneón=Bandoneon; Vihuela; Cavaquinho; Bandurria; Otamatone; Jew's harp=Jaw harp; Spoons
no: Voice=Singing=Choir>That's not an instrument!; Radio=CD=Speaker=Microphone=Headphones>Not an instrument!`);
  Q('e-genre', 'music', 'Name a genre (kind) of music', `
1: Pop=Pop music; Rock=Rock music=Classic rock=Soft rock; Hip hop=Rap=Rap music; Jazz; Classical=Classical music; Country=Country music; Blues; Rock and roll=Rock n roll
2: Heavy metal=Metal=Metal music; Reggae; R&B=Rhythm and blues=RnB; Soul; Funk; Disco; Punk=Punk rock; Folk=Folk music; Electronic=EDM=Dance; Techno; House; Indie=Indie rock=Indie pop; Gospel; Latin; K-pop; Opera; Synthwave; Christmas=Christmas music; Pop rock
3: Swing; Ska; Grunge; Emo; Trap; Drill; Dubstep; Drum and bass=DnB=Drum n bass; Trance; Ambient; Lo-fi=Lofi; Synthpop; New wave; Glam rock; Progressive rock=Prog rock=Prog; Psychedelic rock=Psychedelia; Bluegrass; Polka; Flamenco; Salsa; Bossa nova; Samba; Tango; Reggaeton; Dancehall; Afrobeats=Afrobeat; Calypso; Bollywood; J-pop; Soundtrack; Lullaby; Hard rock; Alternative=Alt rock=Alternative rock; Pop punk; Garage; Grime; Hardstyle; Eurodance; Show tunes=Musicals; Christian=Christian music; Baroque=Baroque music; Celtic=Celtic music; Electro; Children's music=Kids music
4: Zydeco; Fado; Cumbia; Highlife; Soca; Qawwali; Enka; C-pop=Mandopop; Cantopop; Gamelan; Throat singing; Yodelling=Yodeling; Sea shanty=Shanty; Barbershop; A cappella=Acapella; Skiffle; Rockabilly; Doo-wop=Doo wop; Motown; Britpop; Shoegaze; Post-punk; Hardcore; Death metal; Black metal; Thrash metal; Nu metal; Metalcore; Screamo; Math rock; Krautrock; Vaporwave; Hyperpop; Phonk; Chillwave; Trip hop; Big beat; Acid jazz; Bebop; Ragtime; Dixieland; Big band; Gypsy jazz; Free jazz; Cool jazz; Smooth jazz; Neo-soul; Gangsta rap; Boom bap; Crunk; Italo disco; Eurobeat; Happy hardcore; Gabber; Jungle; Breakbeat; UK garage; Future bass; Moombahton; Tropical house; Deep house; Acid house; Detroit techno; Minimal; IDM; Glitch; Noise; Drone; New age; Easy listening; Exotica; Lounge; Mariachi; Ranchera; Norteño=Norteno; Tejano; Banda; Vallenato; Merengue; Bachata; Mambo; Cha-cha-cha; Rumba; Bolero; Zouk; Kompa; Soukous; Mbalax; Juju; Fuji; Kwaito; Amapiano; Gqom; Rai; Chaabi; Gnawa; Taarab; Bongo Flava; Afropop; Rebetiko; Klezmer; Chalga; Turbo-folk; Schlager; Chanson; Musette; Rímur=Rimur
no: Song=Album=Band=Singer=Music>Too general! Name a genre.
strip: music$`);

  Q('e-country', 'geo', 'Name a country', `
1: USA=United States=United States of America=America=US; France; Germany; Spain; Italy; Canada; Brazil
2: United Kingdom=UK=Britain=Great Britain; China; Japan; India; Russia; Australia; Mexico; Egypt; Argentina; Sweden; Norway; Denmark; Finland; Iceland; Ireland=Republic of Ireland=Eire; Netherlands=Holland; Belgium; Switzerland; Austria; Poland; Portugal; Greece; Turkey=Türkiye; South Africa; Nigeria; Kenya; Thailand; Vietnam; South Korea=Korea; Indonesia; Saudi Arabia=Saudi; Chile; Colombia; Peru; Cuba; New Zealand; England; Scotland; Wales; Israel; Ukraine; Morocco; Jamaica; Pakistan; Philippines
3: Hungary; Czechia=Czech Republic=Czech; Romania; Bulgaria; Croatia; Serbia; Slovakia; Slovenia; Lithuania; Latvia; Estonia; Luxembourg; Malta; Cyprus; Monaco; Liechtenstein; Andorra; San Marino; Vatican City=Vatican; Belarus; Moldova; Albania; Bosnia and Herzegovina=Bosnia; Montenegro; North Macedonia=Macedonia; Georgia; Armenia; Azerbaijan; Kazakhstan; Uzbekistan; Mongolia; Nepal; Bangladesh; Sri Lanka; Afghanistan; Iran; Iraq; Syria; Lebanon; Jordan; Yemen; Oman; Qatar; Kuwait; Bahrain; United Arab Emirates=UAE=Emirates; Singapore; Malaysia; Cambodia; Laos; Myanmar=Burma; Taiwan; North Korea; Ethiopia; Ghana; Tanzania; Uganda; Algeria; Tunisia; Libya; Sudan; Senegal; Cameroon; Zimbabwe; Zambia; Angola; Madagascar; Venezuela; Ecuador; Bolivia; Paraguay; Uruguay; Costa Rica; Panama; Guatemala; Honduras; Haiti; Dominican Republic; Bahamas; Barbados; Trinidad and Tobago=Trinidad; Fiji; Papua New Guinea; Northern Ireland; Greenland; Palestine; Congo=Republic of the Congo=Republic of Congo=Congo-Brazzaville; DR Congo=Democratic Republic of the Congo=DRC=Congo-Kinshasa=Democratic Republic of Congo; Ivory Coast=Côte d'Ivoire=Cote d'Ivoire
4: Benin; Botswana; Burkina Faso; Burundi; Cape Verde=Cabo Verde; Central African Republic=CAR; Chad; Comoros; Djibouti; Equatorial Guinea; Eritrea; Eswatini=Swaziland; Gabon; Gambia=The Gambia; Guinea; Guinea-Bissau; Lesotho; Liberia; Malawi; Mali; Mauritania; Mauritius; Mozambique; Namibia; Niger; Rwanda; São Tomé and Príncipe=Sao Tome and Principe=Sao Tome; Seychelles; Sierra Leone; Somalia; South Sudan; Togo; Bhutan; Brunei; Maldives; Tajikistan; Turkmenistan; Kyrgyzstan; Timor-Leste=East Timor; Kosovo; Antigua and Barbuda=Antigua; Belize; Dominica; El Salvador; Grenada; Guyana; Nicaragua; Saint Kitts and Nevis=St Kitts and Nevis=St Kitts; Saint Lucia=St Lucia; Saint Vincent and the Grenadines=St Vincent; Suriname; Kiribati; Marshall Islands; Micronesia; Nauru; Palau; Samoa; Solomon Islands; Tonga; Tuvalu; Vanuatu; Faroe Islands=Faroes
no: Africa=Europe=Asia=Antarctica=Oceania=South America=North America>That's a continent, not a country!; Paris=London=Berlin=Rome=Madrid=Tokyo=Beijing=Washington>That's a city!; Texas=California=Florida=Hawaii=Alaska>A US state, not a country!`);
  Q('e-capital', 'geo', 'Name a capital city', `
1: London; Paris; Washington=Washington DC=Washington D.C.=DC; Tokyo; Berlin; Rome; Madrid
2: Beijing=Peking; Moscow; Reykjavík=Reykjavik; Oslo; Stockholm; Copenhagen=Kaupmannahöfn; Helsinki; Dublin; Amsterdam; Brussels; Vienna; Bern=Berne; Lisbon=Lissabon; Athens; Warsaw; Prague; Budapest; Ottawa; Canberra; Cairo; Delhi=New Delhi; Mexico City; Buenos Aires; Brasília=Brasilia; Seoul; Bangkok; Hanoi; Jakarta; Ankara; Nairobi; Pretoria; Lima; Santiago; Bogotá=Bogota; Havana; Kyiv=Kiev; Edinburgh
3: Wellington; Riyadh; Tehran; Baghdad; Jerusalem; Damascus; Beirut; Amman; Kabul; Islamabad; Dhaka; Kathmandu; Colombo; Kuala Lumpur; Singapore; Manila; Taipei; Pyongyang; Ulaanbaatar=Ulan Bator; Tashkent; Astana; Baku; Tbilisi; Yerevan; Doha; Abu Dhabi; Kuwait City; Muscat; Manama; Sana'a=Sanaa; Addis Ababa; Accra; Abuja; Dakar; Rabat; Algiers; Tunis; Tripoli; Khartoum; Kampala; Dodoma; Lusaka; Harare; Luanda; Kinshasa; Brazzaville; Antananarivo; Maputo; Windhoek; Gaborone; Caracas; Quito; La Paz; Sucre; Asunción=Asuncion; Montevideo; Panama City; San José=San Jose; Guatemala City; Kingston; Port-au-Prince; Santo Domingo; Nassau; Bucharest; Sofia; Belgrade; Zagreb; Ljubljana; Bratislava; Vilnius; Riga; Tallinn; Minsk; Chisinau=Chișinău; Sarajevo; Skopje; Tirana; Podgorica; Pristina=Priština; Valletta; Nicosia; Luxembourg=Luxembourg City; Monaco; Vaduz; San Marino; Vatican City=Vatican; Cardiff; Belfast; Cape Town
4: Andorra la Vella; Nuku'alofa=Nukualofa; Apia; Port Moresby; Suva; Honiara; Port Vila; Majuro; Palikir; Ngerulmud; Funafuti; Tarawa=South Tarawa; Yaren; Malé=Male; Thimphu; Bandar Seri Begawan; Dili; Naypyidaw=Nay Pyi Taw; Vientiane; Phnom Penh; Bishkek; Dushanbe; Ashgabat; Djibouti City=Djibouti; Asmara; Mogadishu; Juba; Bangui; N'Djamena=Ndjamena; Niamey; Bamako; Ouagadougou; Nouakchott; Conakry; Bissau; Freetown; Monrovia; Yamoussoukro; Lomé=Lome; Porto-Novo; Libreville; Malabo=Ciudad de la Paz; São Tomé=Sao Tome; Praia; Banjul; Moroni; Victoria; Port Louis; Kigali; Bujumbura; Lilongwe; Maseru; Mbabane; Belmopan; San Salvador; Tegucigalpa; Managua; Port of Spain; Bridgetown; Castries; Kingstown; St. George's=Saint George's; Basseterre; Roseau; Saint John's=St John's; Paramaribo; Georgetown; Hamilton; Nuuk; Tórshavn=Torshavn; Tel Aviv; Ramallah; Bloemfontein; The Hague=Den Haag; Abidjan; Dar es Salaam; Putrajaya; Sri Jayawardenepura Kotte=Kotte
no: New York=Los Angeles=Sydney=Istanbul=Rio de Janeiro=Mumbai=Toronto=Dubai=Shanghai=Zurich=Geneva=Barcelona=Milan=Munich=Hamburg=Chicago=Miami=Lagos=Johannesburg=Auckland=Melbourne=Vancouver=Montreal=Sao Paulo=Osaka=Hong Kong>A big city, but not a capital!; Europe=Africa=Asia>Name a city!`);
  Q('e-europe', 'geo', 'Name a country in Europe', `
1: France; Germany; Spain; Italy; United Kingdom=UK=Britain=Great Britain; Norway; Sweden
2: Denmark; Finland; Iceland; Ireland=Republic of Ireland; Netherlands=Holland; Belgium; Switzerland; Austria; Poland; Portugal; Greece; Russia; Ukraine; England; Scotland; Wales; Turkey=Türkiye; Hungary; Czechia=Czech Republic; Romania; Croatia
3: Bulgaria; Serbia; Slovakia; Slovenia; Lithuania; Latvia; Estonia; Luxembourg; Malta; Cyprus; Monaco; Liechtenstein; Andorra; San Marino; Vatican City=Vatican; Belarus; Moldova; Albania; Bosnia and Herzegovina=Bosnia; Montenegro; North Macedonia=Macedonia; Northern Ireland
4: Kosovo; Faroe Islands=Faroes; Georgia; Armenia; Azerbaijan; Kazakhstan; Gibraltar; Isle of Man; Jersey; Guernsey; Åland=Aland; Svalbard; Transnistria
no: Japan=China=India=Brazil=Canada=Australia=Egypt=Mexico=USA=Argentina=Thailand=Kenya>That's not in Europe!; Europe>That's the continent itself!`);
  Q('e-asia', 'geo', 'Name a country in Asia', `
1: China; Japan; India; Thailand; South Korea=Korea; Vietnam; Indonesia
2: Philippines; Malaysia; Singapore; Pakistan; Bangladesh; Saudi Arabia; Turkey=Türkiye; Iran; Iraq; Israel; North Korea; Nepal; Sri Lanka; Afghanistan; Mongolia; Taiwan; United Arab Emirates=UAE; Cambodia; Laos; Myanmar=Burma
3: Kazakhstan; Uzbekistan; Syria; Jordan; Lebanon; Yemen; Oman; Qatar; Kuwait; Bahrain; Georgia; Armenia; Azerbaijan; Russia; Cyprus; Palestine
4: Bhutan; Brunei; Maldives; Tajikistan; Turkmenistan; Kyrgyzstan; Timor-Leste=East Timor
no: Australia=New Zealand>That's Oceania, not Asia!; France=Germany=Spain=Italy=Norway>That's Europe!; Brazil=Mexico=Canada=USA=Argentina>Wrong continent!; Kenya=Nigeria=Morocco=South Africa>That's Africa!`);
  Q('e-island', 'geo', 'Name an island', `
1: Iceland; Hawaii; Greenland; Cuba; Madagascar; Ireland; Jamaica
2: Great Britain=Britain; Sicily; Sardinia; Corsica; Crete; Cyprus; Malta; Mallorca=Majorca; Ibiza; Tenerife; Bali; Java; Sumatra; Borneo; Tasmania; New Zealand; Japan; Honshu; Manhattan; Long Island; Puerto Rico; Hispaniola; Barbados; Maldives; Santorini; Mykonos; Rhodes; Capri; Skye=Isle of Skye; Isle of Wight=Wight; Isle of Man; Newfoundland; Sri Lanka; Singapore; Taiwan; Phuket; Zanzibar; Mauritius; Fiji; Tahiti; Bora Bora; Easter Island; Galápagos=Galapagos; Alcatraz; Ellis Island; Philippines; Canary Islands=Canaries; Bahamas
3: Surtsey; Heimaey; Westman Islands=Vestmannaeyjar; Grímsey=Grimsey; Hrísey=Hrisey; Flatey; Viðey=Videy; Lanzarote; Fuerteventura; Gran Canaria; Menorca=Minorca; Madeira; Corfu; Zakynthos=Zante; Kos; Lesbos; Naxos; Gotland; Öland=Oland; Bornholm; Zealand=Sjælland; Funen=Fyn; Rügen; Sylt; Heligoland; Anglesey; Orkney; Shetland; Outer Hebrides=Hebrides; Lindisfarne=Holy Island; Iona; Arran; Mull; Islay; Jura; Lewis=Isle of Lewis; Lundy; Isles of Scilly=Scilly Isles; Jersey; Guernsey; Faroe Islands=Faroes; Svalbard; Vancouver Island; Baffin Island; Bermuda; Antigua; Saint Lucia=St Lucia; Martinique; Guadeloupe; Aruba; Curaçao=Curacao; Trinidad; Tobago; Grenada; Cayman Islands=Grand Cayman; Maui; Oahu; Kauai; Big Island; Guam; Okinawa; Hokkaido; Kyushu; Shikoku; Sakhalin; Jeju; Langkawi; Penang; Sulawesi; Lombok; Komodo; Flores; Timor; New Guinea; Luzon; Mindanao; Palawan; Boracay; Cebu; Staten Island; Key West; Ko Samui=Koh Samui; Hainan; Hong Kong Island; Reunion; Seychelles; Samoa; Tonga; Azores; Kefalonia=Cephalonia; North Sentinel Island=Sentinel Island; Tortuga; Papey; Bahrain; Solomon Islands
4: Pitcairn; Tristan da Cunha; St Helena=Saint Helena; Ascension Island; Falkland Islands=Falklands; South Georgia; Bouvet Island=Bouvet; Kerguelen; Heard Island; Macquarie Island; Lord Howe Island; Norfolk Island; Christmas Island; Cocos Islands; Diego Garcia; Nauru; Tuvalu; Kiribati; Palau; Marshall Islands; Midway; Wake Island; Tikopia; Kodiak; Wrangel Island; Novaya Zemlya; Franz Josef Land; Jan Mayen; Bear Island=Bjørnøya; Spitsbergen; Ellesmere Island; Victoria Island; Elba; Staffa; Harris; Sark; Alderney; Anguilla; Bonaire; Sint Maarten=Saint Martin; Molokai; Lanai; Saipan; Phi Phi; Bohol; Mount Desert Island; Rhode Island; Prince Edward Island; Cape Breton Island; Anticosti; Chiloé=Chiloe; Tierra del Fuego; Robinson Crusoe Island; Socotra
no: Australia=Africa=Asia=Europe=Antarctica=America>Too big! That's a continent.; Atlantis=Neverland=Skull Island=Treasure Island>Not a real island!
strip: ^islandof;^isleof;islands?$`);
  Q('e-landmark', 'geo', 'Name a famous landmark or building', `
1: Eiffel Tower; Big Ben; Statue of Liberty; Great Wall of China=Great Wall; Pyramids=Pyramid=Great Pyramid=Pyramids of Giza=Great Pyramid of Giza=Egyptian pyramids; Colosseum=Coliseum; Taj Mahal
2: Leaning Tower of Pisa=Tower of Pisa=Pisa; Sydney Opera House=Opera House; Golden Gate Bridge; Tower Bridge; Buckingham Palace; Empire State Building; London Eye; Stonehenge; White House; Mount Rushmore=Mt Rushmore; Machu Picchu; Christ the Redeemer=Jesus statue=Statue of Jesus=Cristo Redentor; Burj Khalifa; Acropolis=Parthenon; Sagrada Família=Sagrada Familia; Brandenburg Gate; Notre-Dame=Notre Dame; Louvre; Arc de Triomphe=Triumph arch; Kremlin; Red Square; Tower of London; Windsor Castle; Westminster Abbey; St Paul's Cathedral=Saint Paul's Cathedral; Hollywood Sign; CN Tower; Space Needle; Brooklyn Bridge; Niagara Falls; Grand Canyon; Mount Everest=Everest; Uluru=Ayers Rock; Hallgrímskirkja=Hallgrimskirkja; Blue Lagoon; Harpa; Perlan; Sun Voyager=Sólfarið=Solfarid; London Bridge; Berlin Wall; Twin Towers=World Trade Center; One World Trade Center=Freedom Tower; Chrysler Building; Edinburgh Castle; Disneyland=Disney Castle; Pompeii
3: St Basil's Cathedral=Saint Basil's Cathedral; Hagia Sophia; Blue Mosque; Petra; Angkor Wat; Forbidden City; Tokyo Tower; Tokyo Skytree=Skytree; Alhambra; Neuschwanstein Castle=Neuschwanstein; Palace of Versailles=Versailles; Hoover Dam; Gateway Arch; Times Square; Central Park; Cologne Cathedral; Sistine Chapel; St Peter's Basilica=Saint Peter's Basilica=Vatican; Trevi Fountain; Pantheon; Rialto Bridge; Mont Saint-Michel; Sacré-Cœur=Sacre Coeur; Moulin Rouge; Atomium; Little Mermaid statue=Little Mermaid; Tivoli Gardens=Tivoli; Nyhavn; Sphinx=Great Sphinx; Abu Simbel; Table Mountain; Victoria Falls; Kilimanjaro; Burj Al Arab; Petronas Towers; Marina Bay Sands; Merlion; Borobudur; Grand Palace; Potala Palace; Terracotta Army=Terracotta Warriors; Temple of Heaven; Red Fort; Golden Temple; Mount Fuji; Himeji Castle; Sydney Harbour Bridge=Harbour Bridge; Great Barrier Reef; Chichen Itza; Moai=Easter Island heads; Sugarloaf Mountain; Iguazu Falls=Iguazu; Panama Canal; Lincoln Memorial; Washington Monument; Capitol=US Capitol; Yellowstone; Old Faithful; Yosemite; Wembley Stadium=Wembley; Old Trafford; Anfield; Camp Nou; Santiago Bernabéu=Bernabeu; San Siro; Maracanã=Maracana; Allianz Arena; Madison Square Garden; Gullfoss; Geysir; Þingvellir=Thingvellir; Dettifoss; Skógafoss=Skogafoss; Seljalandsfoss; Jökulsárlón=Jokulsarlon; Vatnajökull=Vatnajokull; Hekla; Eyjafjallajökull; Kaaba=Mecca; Taipei 101; Alþingishúsið=Alþingi; Bessastaðir; Esja; Loch Ness; Trump Tower
4: The Shard=Shard; The Gherkin=Gherkin; Millennium Bridge; Cutty Sark; Royal Albert Hall; Cinque Terre; Ponte Vecchio; Meteora; Mount Olympus; Pergamon; Ephesus; Cappadocia; Pamukkale; Dome of the Rock; Western Wall=Wailing Wall; Church of the Holy Sepulchre; Masada; Valley of the Kings; Karnak; Luxor Temple; Great Mosque of Djenné; Palm Jumeirah; Shwedagon Pagoda; Wat Arun; Oriental Pearl Tower; Lotus Temple; Gateway of India; Hawa Mahal; Fushimi Inari; Kinkaku-ji=Golden Pavilion; Shibuya Crossing; Namsan Tower=N Seoul Tower; Gyeongbokgung; Bondi Beach; Sky Tower; Milford Sound; Hobbiton; Teotihuacan; Angel Falls; Atacama Desert; Salar de Uyuni; Lake Titicaca; Liberty Bell; Pentagon; Pearl Harbor; Mount St Helens; Half Dome; Monument Valley; Antelope Canyon; Mesa Verde; Statue of Unity; Goðafoss=Godafoss; Dimmuborgir; Dyrhólaey=Dyrholaey; Reynisfjara; Snæfellsjökull=Snaefellsjokull; Akureyrarkirkja; Skálholt=Skalholt
no: Paris=London=Rome=Athens=New York>That's a whole city! Name a landmark or a building in it.; Mount=Tower=Bridge=Castle>Which one? Give it a name!`);

  /* ---------------- Easy questions among the hand-written ones ----------------
     Questions above that anyone can answer too: wide, or about things everyone knows. game.js counts them with the
     "e-" ones as everyday questions (the games are mostly those). The others are for fans, one in each game. To make
     a question easy or not, add its id to this list or take it out (the Daily Dive's days change from then on). */
  const EASY = [
    // Geography
    'geo-ia', 'geo-landlocked', 'geo-africa', 'geo-eu-capital', 'geo-us-state', 'geo-island', 'geo-south-america', 'geo-euro',
    'geo-asia-capital', 'geo-germany', 'geo-m', 'geo-b', 'geo-sea', 'k-continent', 'k-nordic', 'k-uk', 'k-stan', 'k-nyc',
    // Animals, food, science
    'an-flightless', 'an-cat', 'k-panthera', 'k-chinese-zodiac', 'fd-nut', 'k-bigmac', 'k-taste', 'k-mm', 'k-english-bfast',
    'k-sushi', 'k-coffee', 'k-planet', 'k-moon', 'k-noble', 'k-bones', 'k-organ', 'k-greek-letter', 'k-zodiac', 'k-rainbow',
    'k-moonphase', 'k-polygon', 'k-time-unit', 'k-months31',
    // Sport and games
    'sp-summer', 'sp-winter', 'sp-premier', 'sp-worldcup', 'sp-nba', 'sp-hosts', 'sp-position', 'k-swim', 'k-basket',
    'k-ringcol', 'k-chess', 'k-monopoly', 'k-pokemon-starter', 'k-pokemon-type', 'k-mariokart', 'k-mc-ore', 'k-mc-wood',
    'k-amongus', 'k-sonic', 'sc-console', 'sc-mario', 'sc-minecraft',
    // Movies, shows, books, music
    'sc-pixar', 'sc-hp', 'sc-princess', 'sc-frozen', 'k-dwarfs', 'k-fellowship', 'k-friends', 'k-simpsons', 'k-scooby',
    'k-pooh', 'k-toystory', 'k-shrek', 'k-lionking', 'k-nemo', 'k-insideout', 'k-minions', 'k-avengers', 'k-guardians',
    'k-xmen', 'k-batman-villain', 'k-spider-villain', 'k-starwars-films', 'k-oz', 'k-alice', 'k-peterpan', 'k-tmnt',
    'k-smurfs', 'k-pawpatrol', 'k-peppa', 'k-dahl', 'k-seuss', 'k-reindeer', 'k-orchestra', 'k-solfege',
    // History and myths
    'k-wonders', 'k-new-wonders', 'k-olympians', 'k-norse',
  ];
  EASY.forEach((id) => { const q = QS.find((x) => x.id === id); if (q) q.easy = true; });

  // Answers are kept as plain text above; game.js turns them into lookup tables when a question is asked.
  window.UtlBank = { TOPICS, QS, EASY };
})();
