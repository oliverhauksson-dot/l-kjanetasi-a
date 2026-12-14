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
   Keep them kinda hard but NICHE: a short list a real fan could know all of (the seven dwarfs, Santa's reindeer), not
   a huge one (dog breeds). Few tier 1 answers, and a long tail of rare ones.
   About a third of each game comes from here; the rest from the 10,000+ built ones in bank/ (see bank/README.md). */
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
3: Cambodia; Czechia; Armenia; Namibia; Zambia; Tanzania; Somalia; Liberia; Gambia=The Gambia; North Macedonia=Macedonia; Bosnia
4: Mauritania; Micronesia; Saint Lucia=St Lucia
no: Kenya=Libya>Close, but that ends in -YA!`);
  Q('geo-landlocked', 'geo', 'Name a country with no coastline (landlocked)', `
1: Switzerland; Austria; Hungary; Czechia=Czech Republic; Mongolia
2: Nepal; Bolivia; Paraguay; Luxembourg; Afghanistan; Kazakhstan; Belarus; Slovakia; Serbia; Liechtenstein; Vatican City=Vatican; San Marino; Andorra; Ethiopia; Uganda; Zimbabwe; Zambia; Chad; Mali; Niger
3: Bhutan; Laos; Uzbekistan; Kyrgyzstan; Tajikistan; Turkmenistan; Moldova; North Macedonia=Macedonia; Kosovo; Armenia; Azerbaijan; Rwanda; Burundi; Malawi; Botswana; South Sudan
4: Lesotho; Eswatini=Swaziland; Burkina Faso; Central African Republic=CAR`);
  Q('geo-africa', 'geo', 'Name a country in Africa', `
1: Egypt; South Africa; Nigeria; Kenya; Morocco
2: Ghana; Ethiopia; Algeria; Tunisia; Libya; Sudan; Somalia; Tanzania; Uganda; Zimbabwe; Madagascar; Senegal; Cameroon; Congo=Republic of the Congo; DR Congo=Democratic Republic of the Congo=DRC=Congo-Kinshasa; Angola; Ivory Coast=Côte d'Ivoire; Mali; Namibia; Rwanda; Zambia; Mozambique; Botswana
3: Niger; Chad; Liberia; Sierra Leone; Gambia=The Gambia; Guinea; Burkina Faso; Benin; Togo; Gabon; Eritrea; Djibouti; Malawi; Lesotho; Eswatini=Swaziland; Mauritius; Mauritania; South Sudan; Burundi; Cape Verde=Cabo Verde; Seychelles; Central African Republic=CAR
4: Equatorial Guinea; Guinea-Bissau; Comoros; São Tomé and Príncipe=Sao Tome`);
  Q('geo-eu-capital', 'geo', 'Name a capital city in Europe', `
1: London; Paris; Berlin; Rome; Madrid; Reykjavík; Oslo; Copenhagen; Stockholm
2: Helsinki; Dublin; Lisbon; Amsterdam; Brussels; Vienna; Athens; Warsaw; Prague; Budapest; Bern; Moscow; Kyiv=Kiev; Tallinn; Riga; Vilnius; Bucharest
3: Sofia; Belgrade; Zagreb; Ljubljana; Bratislava; Luxembourg; Monaco; Valletta; Minsk; Tirana; Sarajevo; Skopje; Podgorica; Chișinău; Nicosia; Edinburgh; Cardiff; Belfast
4: Andorra la Vella; San Marino; Vatican City; Vaduz; Pristina; Tórshavn
no: Geneva=Zurich>Not the capital! It is Bern.;Barcelona>Not the capital! It is Madrid.;Milan=Venice>Not the capital! It is Rome.;Istanbul>Not the capital, and Turkey's capital Ankara is in Asia!`);
  Q('geo-us-state', 'geo', 'Name a US state', `
1: California; Texas; Florida; New York; Hawaii; Alaska
2: Washington; Nevada; Arizona; Colorado; Utah; Oregon; Ohio; Michigan; Illinois; Georgia; Virginia; New Jersey; Massachusetts; Pennsylvania; Tennessee; Louisiana; Kentucky; Kansas; Montana; Oklahoma; Indiana; North Carolina; South Carolina; Alabama; Mississippi; Missouri; Minnesota; Wisconsin; Iowa; Idaho
3: New Mexico; Nebraska; Arkansas; Maryland; Connecticut; Maine; South Dakota; West Virginia
4: Delaware; Rhode Island; New Hampshire; North Dakota; Wyoming; Vermont`);
  Q('geo-island', 'geo', 'Name a country made of one or more islands', `
1: Iceland; Japan; Madagascar; Cuba; Jamaica; Ireland; New Zealand; United Kingdom=UK=Great Britain=Britain
2: Philippines; Indonesia; Sri Lanka; Malta; Cyprus; Singapore; Taiwan; Fiji; Maldives; Bahamas; Haiti; Dominican Republic; Australia; Barbados; Trinidad and Tobago; Mauritius; Seychelles
3: Bahrain; Papua New Guinea; Samoa; Tonga; Vanuatu; Solomon Islands; Cape Verde=Cabo Verde; Comoros; Saint Lucia=St Lucia; Grenada; Dominica; Antigua and Barbuda; East Timor=Timor-Leste; Brunei
4: Tuvalu; Kiribati; Nauru; Palau; Marshall Islands; Micronesia; Saint Kitts and Nevis=St Kitts and Nevis; Saint Vincent and the Grenadines=St Vincent; São Tomé and Príncipe=Sao Tome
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
no: Denmark=Sweden=Poland=Hungary=Czechia=Czech Republic=Romania>In the EU, but they still have their own money!;Iceland=Norway=Switzerland=United Kingdom=UK>Not the euro, they have their own money!`);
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
no: Italy>Close, but the Alps are in the way. Switzerland and Austria are between them!;Hungary>Austria is in between!`);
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
1: Skiing=Alpine skiing=Downhill; Ice hockey=Hockey; Figure skating=Skating; Snowboarding=Snowboard
2: Ski jumping; Bobsleigh=Bobsled; Curling; Speed skating; Biathlon; Cross-country skiing; Luge; Skeleton
3: Freestyle skiing; Nordic combined; Short track; Slalom; Super-G; Halfpipe; Moguls; Big air; Slopestyle; Ski cross; Snowboard cross; Ice dance=Ice dancing
4: Ski mountaineering; Giant slalom; Aerials; Team pursuit; Mass start
no: Sledding=Sledging>Only if it is luge, bobsleigh or skeleton!`);
  Q('sp-premier', 'sport', 'Name a football club that has played in the Premier League', `
1: Manchester United=Man United=Man Utd; Manchester City=Man City; Liverpool; Arsenal; Chelsea; Tottenham=Spurs=Tottenham Hotspur
2: Newcastle=Newcastle United; Aston Villa; Everton; West Ham=West Ham United; Leicester=Leicester City; Brighton; Wolves=Wolverhampton; Crystal Palace; Fulham; Brentford; Nottingham Forest=Forest; Bournemouth; Leeds=Leeds United; Southampton; Burnley; Sunderland; Ipswich=Ipswich Town
3: Norwich; Watford; West Brom=West Bromwich Albion; Stoke=Stoke City; Sheffield United; Middlesbrough; Blackburn=Blackburn Rovers; Bolton=Bolton Wanderers; Wigan=Wigan Athletic; Swansea=Swansea City; Hull=Hull City; Cardiff=Cardiff City; Luton=Luton Town; Huddersfield; Reading; QPR=Queens Park Rangers; Portsmouth; Coventry=Coventry City; Birmingham=Birmingham City; Derby=Derby County; Charlton=Charlton Athletic
4: Sheffield Wednesday; Wimbledon; Oldham=Oldham Athletic; Swindon=Swindon Town; Barnsley; Bradford=Bradford City; Blackpool
no: Real Madrid=Barcelona=Bayern=Bayern Munich=PSG=Juventus=Inter=AC Milan=Ajax=Celtic=Rangers>A big club, but not in the Premier League!;Wrexham=Millwall>Not in the Premier League (yet)!`);
  Q('sp-worldcup', 'sport', 'Name a country that has won the men\'s football World Cup', `
1: Brazil; Argentina; France; Germany; Spain
2: Italy; England
3: Uruguay
no: Netherlands=Holland>So close! They lost 3 finals.;Croatia>Close! Runners-up in 2018.;Portugal>Never won it!;Hungary=Czechoslovakia=Sweden>Runners-up, never winners!;Iceland>Not yet! But what a quarter-final at the Euros in 2016.`);
  Q('sp-nba', 'sport', 'Name an NBA team', `
1: Lakers=Los Angeles Lakers=LA Lakers; Warriors=Golden State=Golden State Warriors; Bulls=Chicago=Chicago Bulls; Celtics=Boston=Boston Celtics
2: Heat=Miami=Miami Heat; Knicks=New York Knicks=New York; Nets=Brooklyn=Brooklyn Nets; Rockets=Houston=Houston Rockets; Spurs=San Antonio=San Antonio Spurs; Mavericks=Mavs=Dallas=Dallas Mavericks; Clippers=LA Clippers; Cavaliers=Cavs=Cleveland; Raptors=Toronto=Toronto Raptors; 76ers=Sixers=Philadelphia; Thunder=Oklahoma City=OKC; Suns=Phoenix=Phoenix Suns; Bucks=Milwaukee=Milwaukee Bucks; Nuggets=Denver=Denver Nuggets
3: Jazz=Utah=Utah Jazz; Trail Blazers=Blazers=Portland; Timberwolves=Minnesota; Hawks=Atlanta=Atlanta Hawks; Magic=Orlando=Orlando Magic; Pistons=Detroit=Detroit Pistons; Pacers=Indiana=Indiana Pacers; Kings=Sacramento=Sacramento Kings
4: Pelicans=New Orleans; Grizzlies=Memphis; Hornets=Charlotte; Wizards=Washington=Washington Wizards
no: Harlem Globetrotters=Globetrotters>Famous, but not in the NBA!;Seattle SuperSonics=SuperSonics=Sonics>They moved away in 2008 and became the Thunder!`);
  Q('sp-f1', 'sport', 'Name a Formula 1 team (now or in the past)', `
1: Ferrari; Red Bull; Mercedes; McLaren
2: Aston Martin; Alpine; Williams; Haas; Racing Bulls=RB=VCARB; Sauber=Kick Sauber; Audi; Cadillac; Renault; AlphaTauri; Toro Rosso; Alfa Romeo; Lotus
3: Force India; Racing Point; Brawn=Brawn GP; Jordan; Benetton; Tyrrell; Brabham; Minardi; Toyota; Honda; BAR=British American Racing; Jaguar; Caterham; Marussia; Manor; Virgin=Virgin Racing; HRT=Hispania
4: Stewart; Arrows; Ligier; Prost; Super Aguri; Spyker; Midland; March; BRM; Cooper; Vanwall; Maserati; Matra; Wolf; Shadow; Hesketh; Lola; Simtek; Pacific; Forti; Zakspeed; Osella; Toleman; Penske; Surtees; Ensign; Fittipaldi=Copersucar; Lancia; Leyton House; Onyx; Larrousse; Footwork; Coloni
no: Porsche=Lamborghini=Bugatti>Fast cars, but they never had their own F1 team like that!`);
  Q('sp-hosts', 'sport', 'Name a country that has hosted the Summer Olympics', `
1: Greece; USA=United States=America; United Kingdom=UK=Great Britain=Britain=England; China; Japan; France; Brazil
2: Australia; Spain; Germany; Italy; Mexico; Canada; Russia=Soviet Union=USSR; South Korea=Korea
3: Sweden; Netherlands=Holland; Belgium; Finland
no: Norway>Only the WINTER Olympics (1952 and 1994)!;Switzerland=Austria=Bosnia=Yugoslavia>Only the WINTER Olympics!;Iceland>Not yet!;India>Not yet!`);
  Q('sp-position', 'sport', 'Name a position in football (soccer)', `
1: Goalkeeper=Keeper=Goalie; Defender; Midfielder; Striker
2: Winger; Centre-back=Center back=CB; Full-back; Left-back=LB; Right-back=RB; Forward; Wing-back; Attacking midfielder=CAM; Defensive midfielder=CDM; Central midfielder=CM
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
1: PlayStation=PS1; PlayStation 5=PS5; PlayStation 4=PS4; Nintendo Switch=Switch; Xbox
2: Nintendo Switch 2=Switch 2; Xbox One; Xbox 360; Xbox Series X=Series X; Xbox Series S=Series S; PlayStation 3=PS3; PlayStation 2=PS2; Wii; Wii U; Nintendo 64=N64; GameCube; Game Boy; Nintendo DS=DS; Nintendo 3DS=3DS; Steam Deck; PSP=PlayStation Portable; Game Boy Advance=GBA; NES=Nintendo Entertainment System; SNES=Super Nintendo
3: PS Vita=PlayStation Vita; Mega Drive=Sega Genesis=Genesis=Sega Mega Drive; Dreamcast; Sega Saturn=Saturn; Master System; Game Gear; Atari 2600=Atari; Game Boy Color; Nintendo 2DS=2DS; Switch Lite; Meta Quest=Oculus Quest=Quest; Famicom
4: Virtual Boy; Neo Geo; TurboGrafx-16=PC Engine; Atari Jaguar=Jaguar; Atari Lynx=Lynx; 3DO; Ouya; Intellivision; ColecoVision; Magnavox Odyssey=Odyssey; Sega CD; 32X; Game & Watch=Game and Watch; DSi; WonderSwan; N-Gage; Pippin; Steam Machine; ROG Ally; Playdate; Evercade; Analogue Pocket; Vectrex; CD-i; PlayStation Portal
no: PC=Computer=Laptop=iPad=Phone>You can play games on it, but it is not a console!`);
  Q('sc-mario', 'games', 'Name a character from the Mario games', `
1: Mario; Luigi; Princess Peach=Peach; Bowser; Yoshi; Toad
2: Wario; Waluigi; Daisy=Princess Daisy; Rosalina; Donkey Kong=DK; Diddy Kong; Koopa Troopa=Koopa; Goomba; Boo; Shy Guy; Bowser Jr=Bowser Junior; Toadette; Birdo; King Boo; Dry Bones; Piranha Plant; Bob-omb; Chain Chomp; Lakitu; Kamek
3: Thwomp; Blooper; Cheep Cheep; Hammer Bro=Hammer Bros; Petey Piranha; Pauline; Funky Kong; Cranky Kong; Dixie Kong; Nabbit; Toadsworth; Professor E. Gadd=E Gadd; Captain Toad; Baby Mario; Baby Luigi; Baby Peach; Metal Mario; Dry Bowser; Wiggler; Monty Mole; Spiny; Buzzy Beetle; Bullet Bill; Banzai Bill; Magikoopa; Koopalings; Larry=Larry Koopa; Morton=Morton Koopa; Wendy=Wendy O. Koopa; Iggy=Iggy Koopa; Roy=Roy Koopa; Lemmy=Lemmy Koopa; Ludwig=Ludwig von Koopa; Cappy; Pom Pom; Boom Boom; Fawful; Luma; Paratroopa=Koopa Paratroopa; Pokey; Fuzzy
4: Tatanga; Wart; Mouser; Cackletta; Count Bleck; Dimentio; Geno; Mallow; Smithy; Kammy Koopa; Foreman Spike; Prince Florian; Goombella; Vivian; Bombette; Kooper; Parakarry; Lady Bow; Watt; Sushie; Lakilester; Admiral Bobbery; Flurrie; Ms. Mowz; Olivia; Huey; Lubba
no: Link=Zelda=Kirby=Pikachu=Sonic>Nintendo (or Sega), but not from the Mario games!`);
  Q('sc-ghibli', 'screen', 'Name a Studio Ghibli film', `
1: Spirited Away; My Neighbor Totoro=Totoro=My Neighbour Totoro; Howl's Moving Castle; Ponyo
2: Kiki's Delivery Service; Princess Mononoke; Castle in the Sky=Laputa; The Boy and the Heron; Arrietty=The Secret World of Arrietty; Porco Rosso; Grave of the Fireflies; The Wind Rises; Whisper of the Heart; When Marnie Was There; The Cat Returns
3: Nausicaä of the Valley of the Wind=Nausicaä; Pom Poko; Only Yesterday; The Tale of the Princess Kaguya=Princess Kaguya; From Up on Poppy Hill; Tales from Earthsea; Earwig and the Witch; My Neighbors the Yamadas; Ocean Waves; The Red Turtle
no: Your Name=Suzume=Weathering with You>Beautiful, but that is not Studio Ghibli!;Akira=Pokemon=Naruto=Demon Slayer>Anime, but not Studio Ghibli!`);
  Q('sc-hp', 'screen', 'Name a Harry Potter character', `
1: Harry Potter=Harry; Hermione=Hermione Granger; Ron=Ron Weasley; Dumbledore=Albus Dumbledore; Voldemort=Lord Voldemort=Tom Riddle; Hagrid
2: Snape=Severus Snape; Draco=Draco Malfoy=Malfoy; Dobby; Sirius=Sirius Black; Neville=Neville Longbottom; Ginny=Ginny Weasley; Fred=Fred Weasley; George=George Weasley; Luna=Luna Lovegood; McGonagall=Professor McGonagall; Hedwig; Bellatrix=Bellatrix Lestrange; Lupin=Remus Lupin; Dudley=Dudley Dursley; Vernon Dursley=Uncle Vernon; Petunia Dursley=Aunt Petunia; Cedric=Cedric Diggory; Lucius=Lucius Malfoy; Molly Weasley=Mrs Weasley; Arthur Weasley=Mr Weasley; Percy=Percy Weasley; Umbridge=Dolores Umbridge; Quirrell; Lockhart=Gilderoy Lockhart; Moaning Myrtle=Myrtle; Nearly Headless Nick; Wormtail=Peter Pettigrew; Cho=Cho Chang; Fleur=Fleur Delacour; Krum=Viktor Krum; Filch=Argus Filch; Crookshanks; Scabbers; Fawkes; Buckbeak; Kreacher; Mad-Eye Moody=Moody=Alastor Moody; Tonks=Nymphadora Tonks; Bill Weasley; Charlie Weasley; Lily Potter; James Potter; Slughorn=Horace Slughorn; Grindelwald=Gellert Grindelwald; Nagini; Aragog; Fluffy; Dean Thomas; Seamus=Seamus Finnigan
3: Kingsley Shacklebolt=Kingsley; Cornelius Fudge=Fudge; Rufus Scrimgeour; Lavender Brown; Parvati Patil; Padma Patil; Oliver Wood; Lee Jordan; Angelina Johnson; Katie Bell; Colin Creevey; Ernie Macmillan; Crabbe; Goyle; Pansy Parkinson; Blaise Zabini; Narcissa Malfoy; Fenrir Greyback=Greyback; Barty Crouch; Trelawney=Sybill Trelawney; Flitwick; Professor Sprout=Sprout; Madam Pomfrey; Madam Hooch; Ollivander; Griphook; Peeves; Bloody Baron; Fat Lady; Grawp; Firenze; Winky; Aberforth Dumbledore=Aberforth; Ariana Dumbledore; Xenophilius Lovegood; Rita Skeeter; Mundungus Fletcher; Madame Maxime; Karkaroff=Igor Karkaroff; Newt Scamander; Scorpius Malfoy; Albus Severus Potter; Teddy Lupin; Rose Weasley; Cormac McLaggen; Romilda Vane; Stan Shunpike; Errol; Pigwidgeon; Norbert; Trevor; Mrs Norris; Nicolas Flamel; Godric Gryffindor; Helga Hufflepuff; Rowena Ravenclaw; Salazar Slytherin
4: Grey Lady; Fat Friar; Gregorovitch; Pius Thicknesse; Yaxley; Dolohov; Rodolphus Lestrange; Alecto Carrow; Amycus Carrow; Theodore Nott; Millicent Bulstrode; Bane; Ronan; Magorian; Grubbly-Plank; Charity Burbage; Frank Longbottom; Alice Longbottom; Augusta Longbottom; Ted Tonks; Andromeda Tonks; Regulus Black; Walburga Black; Phineas Nigellus; Merope Gaunt; Marvolo Gaunt; Morfin Gaunt; Hepzibah Smith; Hokey; Kendra Dumbledore; Bathilda Bagshot; Dedalus Diggle; Arabella Figg=Mrs Figg; Amos Diggory; Ludo Bagman; Bertha Jorkins; Marcus Flint; Dennis Creevey; Ernie Prang; Mafalda Hopkirk; Dirk Cresswell; Hannah Abbott; Justin Finch-Fletchley; Zacharias Smith; Marietta Edgecombe; Michael Corner; Terry Boot`);
  Q('sc-minecraft', 'games', 'Name a mob in Minecraft', `
1: Creeper; Zombie; Skeleton; Enderman; Spider; Pig; Cow; Sheep; Chicken; Villager
2: Ender Dragon; Wither; Witch; Slime; Blaze; Ghast; Iron Golem; Wolf=Dog; Cat; Horse; Axolotl; Bee; Warden; Phantom; Drowned; Piglin; Zombified Piglin=Zombie Pigman; Squid; Fox; Panda; Polar Bear; Parrot; Rabbit; Llama; Snow Golem; Pillager; Wither Skeleton; Zombie Villager; Cave Spider; Magma Cube; Goat; Frog; Turtle; Dolphin; Camel; Sniffer; Armadillo; Allay; Silverfish; Bat
3: Husk; Stray; Shulker; Guardian; Elder Guardian; Endermite; Hoglin; Strider; Breeze; Ocelot; Donkey; Mule; Mooshroom; Cod; Salmon; Pufferfish; Tropical Fish; Wandering Trader; Evoker; Vindicator; Vex; Ravager; Piglin Brute; Glow Squid; Tadpole; Bogged; Creaking; Happy Ghast; Copper Golem; Trader Llama
4: Zoglin; Illusioner; Skeleton Horse; Zombie Horse; Giant; Ghastling; Nautilus; Zombie Nautilus; Parched; Camel Husk; Killer Bunny
no: Steve=Alex>That is the player, not a mob!;Herobrine>Only a legend!`);
  Q('sc-princess', 'screen', 'Name a Disney princess (or queen)', `
1: Cinderella; Ariel; Belle; Snow White; Jasmine; Rapunzel
2: Aurora=Sleeping Beauty; Mulan; Pocahontas; Tiana; Moana; Merida; Elsa; Anna
3: Raya; Vanellope; Sofia=Sofia the First; Elena=Elena of Avalor; Kida; Queen Iduna=Iduna
4: Eilonwy; Princess Leia=Leia; Giselle; Melody; Atta; Dot; Tiger Lily
no: Fiona>That is Shrek, not Disney!;Peach=Daisy=Zelda>That is Nintendo, not Disney!;Asha=Mirabel=Esmeralda=Meg=Megara>A Disney hero, but not a princess!`);
  Q('sc-frozen', 'screen', 'Name a character from Frozen or Frozen II', `
1: Elsa; Anna; Olaf
2: Kristoff; Sven; Hans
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
2: United Kingdom=UK; France; Netherlands=Holland; Israel; Norway; Denmark; Finland; Switzerland; Austria; Germany; Portugal; Bulgaria
3: Luxembourg; Spain; Russia; Serbia; Greece; Estonia; Latvia; Turkey; Azerbaijan; Belgium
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
1: Ross; Rachel; Joey; Chandler
2: Monica; Phoebe
3: Ross Geller; Rachel Green; Joey Tribbiani; Chandler Bing
4: Monica Geller; Phoebe Buffay
no: Gunther=Janice=Mike=Emily=Ben=Carol=Susan>Not one of the six friends!`);
  Q('k-simpsons', 'screen', 'Name a member of the Simpson family', `
1: Homer; Bart; Lisa; Marge
2: Maggie; Grampa=Abe=Abraham; Santa's Little Helper
3: Snowball=Snowball II; Mona; Patty; Selma
4: Herb=Herbert Powell; Jacqueline=Jacqueline Bouvier; Ling; Cyrus; Orville; Hugo; Eliza`);
  Q('k-scooby', 'screen', 'Name a member of the Scooby-Doo gang (Mystery Inc.)', `
1: Scooby-Doo=Scooby; Shaggy
2: Velma; Fred=Freddie
3: Daphne
4: Scrappy-Doo=Scrappy
no: Mystery Machine>That's their van!`);
  Q('k-pooh', 'books', 'Name a character from Winnie-the-Pooh', `
1: Winnie the Pooh=Pooh; Piglet; Tigger; Eeyore
2: Christopher Robin; Owl; Rabbit
3: Kanga; Roo
4: Heffalump=Heffalumps; Woozle=Woozles; Lumpy; Gopher; Kessie; Darby; Buster`);
  Q('k-toystory', 'screen', 'Name a character from the Toy Story movies', `
1: Woody; Buzz Lightyear=Buzz; Jessie; Mr. Potato Head=Potato Head
2: Rex; Slinky=Slinky Dog; Hamm; Bo Peep=Bo; Andy; Bullseye; Lotso; Forky
3: Sid; Aliens=Little Green Men=Alien; Zurg=Emperor Zurg; Mrs. Potato Head; Ken; Barbie; Stinky Pete=Prospector; Al=Al McWhiggin; Bonnie; Sarge; Wheezy; Gabby Gabby; Duke Caboom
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
3: Envy; Embarrassment; Ennui
4: Nostalgia
no: Riley>That's the girl, not an emotion!;Bing Bong>That's her imaginary friend!`);
  Q('k-minions', 'screen', 'Name a Minion (or a member of Gru\'s family) from Despicable Me', `
1: Gru; Kevin; Bob; Stuart
2: Agnes; Margo; Edith; Dave
3: Dr. Nefario=Nefario; Jerry; Carl; Lucy=Lucy Wilde; Phil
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
1: Star-Lord=Peter Quill; Groot; Rocket=Rocket Raccoon; Gamora; Drax
2: Mantis; Nebula
3: Yondu; Kraglin
4: Cosmo; Adam Warlock; Phyla=Phyla-Vell; Blurp`);
  Q('k-xmen', 'screen', 'Name a member of the X-Men', `
1: Wolverine=Logan; Professor X=Charles Xavier; Storm; Cyclops; Jean Grey=Marvel Girl=Phoenix
2: Beast; Rogue; Mystique; Magneto; Iceman; Gambit; Nightcrawler; Deadpool
3: Colossus; Kitty Pryde=Shadowcat; Jubilee; Angel=Archangel; Psylocke; Cable; Emma Frost; Havok
4: Bishop; Polaris; Banshee; Forge; Dazzler; Sunfire; Thunderbird; Longshot; Armor; Pixie; Magik; Northstar; Domino; Sunspot; Cannonball; Wolfsbane`);
  Q('k-batman-villain', 'screen', 'Name a Batman villain', `
1: Joker; Penguin; Riddler; Catwoman; Bane
2: Two-Face; Harley Quinn; Poison Ivy; Scarecrow; Mr. Freeze
3: Ra's al Ghul; Killer Croc; Mad Hatter; Hush; Clayface; Black Mask; Deathstroke
4: Hugo Strange; Victor Zsasz=Zsasz=Mr. Zsasz; Firefly; Man-Bat; Calendar Man; Ventriloquist=Scarface; Killer Moth; Talia al Ghul=Talia; Court of Owls; Professor Pyg; Solomon Grundy; Blockbuster; Anarky; Maxie Zeus; Black Spider; Copperhead; KGBeast; Lady Shiva`);
  Q('k-spider-villain', 'screen', 'Name a Spider-Man villain', `
1: Green Goblin; Venom; Doctor Octopus=Doc Ock
2: Sandman; Vulture; Electro; Mysterio; Lizard; Carnage
3: Kraven=Kraven the Hunter; Rhino; Scorpion; Hobgoblin; Kingpin; Shocker; Morbius
4: Chameleon; Jackal; Tombstone; Hammerhead; Mister Negative; Tinkerer; Beetle; Prowler; Boomerang; Morlun; Silvermane; Hydro-Man; Spot; Puma; Swarm; Molten Man`);
  Q('k-starwars-films', 'screen', 'Name a Star Wars movie (any title, with or without its episode number)', `
1: A New Hope; The Empire Strikes Back=Empire Strikes Back; Return of the Jedi
2: The Phantom Menace=Phantom Menace; Revenge of the Sith; The Force Awakens; Attack of the Clones
3: The Last Jedi; The Rise of Skywalker; Rogue One
4: Solo; The Clone Wars`);
  Q('k-hp-books', 'books', 'Name a Harry Potter book (the 7 main ones)', `
1: Philosopher's Stone=Sorcerer's Stone=Harry Potter and the Philosopher's Stone; Deathly Hallows
2: Chamber of Secrets; Prisoner of Azkaban; Goblet of Fire
3: Order of the Phoenix
4: Half-Blood Prince
no: Cursed Child>A play, not one of the 7 books!;Fantastic Beasts>That's another story!`);
  Q('k-oz', 'books', 'Name a character from The Wizard of Oz', `
1: Dorothy; Scarecrow; Tin Man=Tin Woodman; Cowardly Lion=Lion
2: Toto; Wicked Witch of the West=Wicked Witch; Glinda=Good Witch
3: The Wizard=Wizard=Wizard of Oz=Oz; Munchkins=Munchkin; Flying Monkeys=Winged Monkeys
4: Aunt Em; Uncle Henry; Wicked Witch of the East; Miss Gulch; Professor Marvel; Winkies`);
  Q('k-alice', 'books', 'Name a character from Alice in Wonderland', `
1: Alice; Cheshire Cat; Mad Hatter=Hatter; White Rabbit
2: Queen of Hearts; March Hare; Caterpillar
3: Dormouse; Tweedledum; Tweedledee; King of Hearts; Mock Turtle; Knave of Hearts
4: Gryphon; Duchess; Bill the Lizard; Dodo; Jabberwock; Humpty Dumpty; Mouse; Cook; White Queen; Red Queen`);
  Q('k-peterpan', 'books', 'Name a character from Peter Pan', `
1: Peter Pan=Peter; Tinker Bell; Captain Hook=Hook; Wendy
2: Smee=Mr. Smee; John; Michael; Tick-Tock the Crocodile=Crocodile
3: Tiger Lily; Lost Boys; Nana
4: Mr. Darling; Mrs. Darling; Starkey; Tootles; Nibs; Slightly; Curly; The Twins`);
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
1: Fire; Water; Grass; Electric
2: Psychic; Normal; Flying; Ice; Ghost; Dragon
3: Poison; Ground; Rock; Bug; Fighting; Dark
4: Steel; Fairy
no: Light=Wind=Metal=Earth>Not a Pokémon type!`);
  Q('k-pacman', 'games', 'Name one of the ghosts in Pac-Man', `
1: Blinky
2: Pinky
3: Inky
4: Clyde
no: Pac-Man=Ms. Pac-Man>That's the one they chase!`);
  Q('k-mariokart', 'games', 'Name an item you can get in Mario Kart', `
1: Banana; Red Shell; Blue Shell=Spiny Shell; Mushroom; Green Shell
2: Star=Super Star; Lightning=Lightning Bolt; Bullet Bill; Bob-omb=Bomb; Golden Mushroom=Gold Mushroom
3: Blooper=Squid; Coin; Triple Mushroom; Triple Red Shells; Triple Green Shells; Triple Bananas; Fire Flower; Boo; Super Horn=Horn
4: Fake Item Box=Fake Item; Piranha Plant; Boomerang Flower=Boomerang; Crazy Eight=Crazy 8; Feather; Mega Mushroom; Thunder Cloud; POW Block=POW; Super Leaf=Leaf; Ice Flower; Hammer; Chain Chomp`);
  Q('k-mc-ore', 'games', 'Name an ore or ore block in Minecraft', `
1: Diamond; Iron; Gold; Coal
2: Emerald; Redstone; Lapis Lazuli=Lapis
3: Copper; Netherite=Ancient Debris; Nether Quartz=Quartz
4: Nether Gold; Deepslate Diamond; Deepslate Iron; Deepslate Gold; Deepslate Coal; Deepslate Emerald; Deepslate Redstone; Deepslate Lapis Lazuli; Deepslate Copper; Gilded Blackstone`);
  Q('k-mc-wood', 'games', 'Name a type of wood (tree) in Minecraft', `
1: Oak; Birch; Spruce
2: Jungle; Acacia; Dark Oak
3: Cherry; Mangrove; Bamboo
4: Crimson; Warped; Pale Oak`);
  Q('k-amongus', 'games', 'Name a crewmate colour in Among Us', `
1: Red; Blue; Green; Yellow; Black
2: Pink; Orange; White; Purple; Cyan
3: Brown; Lime
4: Maroon; Rose; Banana; Gray=Grey; Tan; Coral`);
  Q('k-sonic', 'games', 'Name a character from the Sonic games', `
1: Sonic; Tails; Knuckles; Dr. Eggman=Eggman=Robotnik=Dr. Robotnik
2: Shadow; Amy=Amy Rose; Silver; Rouge
3: Metal Sonic; Blaze; Cream; Big the Cat=Big; Chaos; Infinite
4: Espio; Vector; Charmy; Omega=E-123 Omega; Jet; Wave; Storm; Mighty; Ray; Cheese; Chao; Marine; Sticks; Zavok; Fang; Bean; Bark; Tikal; Mephiles; Orbot; Cubot`);
  /* Science, myths, history, everyday lists */
  Q('k-planet', 'science', 'Name a planet in our solar system (or a dwarf planet)', `
1: Mars; Jupiter; Saturn; Earth
2: Venus; Mercury; Neptune; Uranus
3: Pluto
4: Ceres; Eris; Haumea; Makemake
no: Sun=Moon>Not a planet!;Sedna=Quaoar=Gonggong=Orcus>Maybe a dwarf planet one day, but not an official one!`);
  Q('k-moon', 'science', 'Name a moon of a planet in our solar system', `
1: The Moon=Moon=Luna; Titan; Europa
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
1: Skull; Femur; Rib=Ribs; Spine=Backbone; Jaw=Jawbone
2: Tibia; Fibula; Humerus; Radius; Ulna; Pelvis=Hip bone; Kneecap=Patella; Collarbone=Clavicle; Shoulder blade=Scapula; Sternum=Breastbone; Vertebra=Vertebrae; Mandible; Cranium
3: Coccyx=Tailbone; Sacrum; Phalanges=Phalanx; Metacarpals=Metacarpal; Metatarsals=Metatarsal; Carpals; Tarsals; Hyoid; Maxilla; Stapes=Stirrup; Ilium; Ischium; Pubis; Calcaneus=Heel bone; Talus=Ankle bone; Atlas; Axis
4: Incus=Anvil; Malleus=Hammer; Scaphoid; Lunate; Triquetrum; Pisiform; Trapezium; Trapezoid; Capitate; Hamate; Cuboid; Navicular; Cuneiform; Zygomatic=Cheekbone; Sphenoid; Ethmoid; Vomer; Lacrimal; Nasal; Palatine; Occipital; Parietal; Temporal; Frontal; Sesamoid`);
  Q('k-organ', 'science', 'Name an organ in the human body', `
1: Heart; Brain; Lungs=Lung; Liver; Stomach; Skin
2: Kidney=Kidneys; Intestine=Intestines=Gut=Small intestine=Large intestine=Colon; Pancreas; Bladder; Spleen; Eyes=Eye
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
1: Dragon; Tiger; Rat; Snake
2: Monkey; Horse; Dog; Rabbit=Hare; Pig=Boar
3: Ox=Cow=Buffalo; Rooster=Chicken; Goat=Sheep=Ram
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
1: Top hat=Hat; Car=Racing car; Dog=Scottie dog=Scottie; Boat=Battleship=Ship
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
1: Great Pyramid of Giza=Pyramids=Pyramid of Giza=Great Pyramid
2: Hanging Gardens of Babylon=Hanging Gardens; Colossus of Rhodes=Colossus
3: Lighthouse of Alexandria=Pharos; Statue of Zeus=Statue of Zeus at Olympia
4: Temple of Artemis=Temple of Artemis at Ephesus; Mausoleum at Halicarnassus=Mausoleum
no: Great Wall=Great Wall of China=Colosseum=Taj Mahal=Machu Picchu=Petra=Christ the Redeemer=Chichen Itza>That's one of the NEW seven wonders!;Stonehenge=Sphinx=Parthenon=Eiffel Tower>Not one of the seven!`);
  Q('k-new-wonders', 'history', 'Name one of the New Seven Wonders of the World (chosen in 2007)', `
1: Great Wall of China=Great Wall; Taj Mahal; Colosseum
2: Machu Picchu; Christ the Redeemer=Cristo Redentor; Petra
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
1: Rudolph; Dasher; Comet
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
no: Estonia=Netherlands=Scotland=Germany>Not a Nordic land!`);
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
3: DR Congo=Congo DR=Democratic Republic of the Congo=Zaire; Republic of the Congo=Congo; São Tomé and Príncipe=Sao Tome=São Tomé
4: Kiribati; Maldives
no: Peru=Venezuela=Tanzania=Ethiopia=Nigeria=Malaysia=Singapore>Close, but the equator misses it!`);
  Q('k-danube', 'geo', 'Name a country the Danube river flows through', `
1: Germany; Austria; Hungary
2: Slovakia; Serbia; Romania
3: Bulgaria; Croatia
4: Moldova; Ukraine
no: Czechia=Czech Republic=Switzerland=Poland=Italy=Bosnia>Not on the Danube!`);
  Q('k-nile', 'geo', 'Name a country the Nile river (or its branches) flows through', `
1: Egypt; Sudan
2: Uganda; Ethiopia; South Sudan
3: Kenya; Tanzania; Rwanda; Burundi
4: DR Congo=Democratic Republic of the Congo=Congo; Eritrea
no: Libya=Chad=Somalia>Not on the Nile!`);
  Q('k-alps', 'geo', 'Name a country that has part of the Alps', `
1: Switzerland; Austria; France; Italy
2: Germany; Slovenia
3: Liechtenstein
4: Monaco
no: Spain=Norway=Andorra=Czechia>Mountains, but not the Alps!`);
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
no: Japan=United States=USA>Very close across the sea, but no land border!`);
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
2: Queens; The Bronx=Bronx; Harlem
3: Staten Island; Times Square; Wall Street; Central Park; SoHo; Chinatown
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
2: United Kingdom=UK=Britain; Greece; Georgia; Australia; New Zealand
3: Scotland; Tonga; Dominican Republic; Malta; Jamaica; Burundi; Faroe Islands
4: Fiji; Tuvalu; Dominica
no: Japan=Turkey=China=Canada>No cross on that flag!`);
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
no: Wales=Belgium=Germany=Spain=Netherlands>Iceland didn't play them there!`);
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
1: Beef=Patty=Patties=Burger; Cheese; Lettuce=Salad; Bun=Bread
2: Big Mac sauce=Special sauce=Sauce=Mac sauce; Pickles=Pickle=Gherkin=Gherkins; Onion=Onions
3: Sesame seeds=Sesame=Sesame seed bun
4: Middle bun=Club layer=Third bun; Salt; Pepper
no: Tomato=Bacon=Ketchup=Egg>Not in a Big Mac!`);
  Q('k-taste', 'food', 'Name one of the five basic tastes', `
1: Sweet; Salty; Sour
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
2: Toast; Mushrooms=Mushroom; Tomato=Tomatoes=Grilled tomato; Black pudding; Hash browns=Hash brown
3: Fried bread; White pudding; Potato cakes; Bubble and squeak
4: Scrambled eggs; Poached egg; Kidneys; Liver; Kippers; Haggis; Soda bread; Oatcake=Oatcakes; Laverbread; Brown sauce=HP sauce; Ketchup; Tea
no: Pancakes=Waffles=Syrup=Croissant>That's not English breakfast!`);
  Q('k-sushi', 'food', 'Name a kind of sushi (or something served with it)', `
1: Maki; Nigiri; Sashimi; California roll; Wasabi; Soy sauce
2: Temaki=Hand roll; Uramaki=Inside-out roll; Salmon=Sake; Tuna=Maguro; Ginger=Gari=Pickled ginger; Nori=Seaweed; Avocado
3: Chirashi; Gunkan=Gunkanmaki; Inari; Futomaki; Hosomaki; Ebi=Shrimp=Prawn; Unagi=Eel; Tamago=Tamagoyaki=Egg; Ikura=Salmon roe; Tobiko; Edamame; Miso soup; Dragon roll; Rainbow roll; Philadelphia roll
4: Oshizushi=Oshi sushi; Temari; Hamachi=Yellowtail; Uni=Sea urchin; Toro; Saba=Mackerel; Tako=Octopus; Ika=Squid; Hotate=Scallop; Kappa maki=Kappamaki; Tekkamaki; Spicy tuna roll; Masago; Narezushi; Kanpyo; Shiso
no: Ramen=Udon=Tempura=Gyoza>Japanese, but not sushi!`);
  Q('k-steak', 'food', 'Name a cut of steak', `
1: Ribeye=Rib eye; Sirloin; T-bone; Fillet=Filet=Tenderloin=Filet mignon
2: Rump; Porterhouse; Flank; Skirt; Tomahawk; New York strip=Strip=Striploin; Brisket
3: Flat iron; Hanger=Hanger steak; Picanha; Tri-tip; Chuck; Entrecôte=Entrecote; Châteaubriand=Chateaubriand; Denver; Bavette
4: Onglet; Rib cap=Spinalis; Oyster blade; Cowboy steak; Delmonico; Culotte; Teres major; Bistecca alla fiorentina=Fiorentina; Sirloin cap; Point steak
no: Wagyu=Angus=Kobe>That's a kind of cattle, not a cut!`);
  Q('k-coffee', 'food', 'Name a coffee drink you can order in a café', `
1: Latte; Cappuccino; Espresso; Americano
2: Mocha=Caffè mocha; Macchiato; Flat white; Iced coffee; Frappuccino=Frappé
3: Cortado; Ristretto; Lungo; Doppio; Affogato; Irish coffee; Cold brew; Café au lait; Filter coffee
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
1: Freestyle=Front crawl=Crawl; Breaststroke; Backstroke; Butterfly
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
1: Point guard; Center=Centre
2: Shooting guard; Power forward; Small forward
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
1: Flute; Trumpet; Saxophone=Sax; Clarinet; Trombone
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
1: Peppa; George; Mummy Pig; Daddy Pig
2: Suzy Sheep; Rebecca Rabbit; Danny Dog; Pedro Pony; Grandpa Pig; Granny Pig; Madame Gazelle; Zoe Zebra; Candy Cat; Mr. Dinosaur
3: Emily Elephant; Freddy Fox; Richard Rabbit; Miss Rabbit; Mr. Bull; Gerald Giraffe; Mr. Potato; Wendy Wolf; Kylie Kangaroo; Belinda Bear; Chloé Pig=Chloe; Grampy Rabbit; Mr. Zebra; Teddy
4: Molly Mole; Delphine Donkey; Didier Donkey; Mandy Mouse; Pandora Panda; Peggi and Pando=Peggi=Pando; Edmond Elephant; Alexander Pig; Uncle Pig; Auntie Pig; Mr. Fox; Doctor Brown Bear; Mr. Rabbit; Grandad Dog; Captain Dog; Mr. Wolf; Polly Parrot`);
  Q('k-dahl', 'books', 'Name a book by Roald Dahl', `
1: Charlie and the Chocolate Factory; Matilda; The BFG=BFG; The Witches=Witches
2: James and the Giant Peach; Fantastic Mr Fox=Fantastic Mr. Fox; The Twits=Twits; George's Marvellous Medicine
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
2: The Lorax=Lorax; Horton Hears a Who; Oh, the Places You'll Go=Oh the Places You'll Go; One Fish Two Fish Red Fish Blue Fish=One Fish Two Fish
3: Fox in Socks; Hop on Pop; The Sneetches; Yertle the Turtle; Horton Hatches the Egg; The Cat in the Hat Comes Back; There's a Wocket in My Pocket; Dr. Seuss's ABC
4: The Butter Battle Book; Bartholomew and the Oobleck; If I Ran the Zoo; If I Ran the Circus; McElligot's Pool; The 500 Hats of Bartholomew Cubbins; And to Think That I Saw It on Mulberry Street; Oh, the Thinks You Can Think; Mr. Brown Can Moo; I Can Read with My Eyes Shut; Ten Apples Up on Top; Great Day for Up; Happy Birthday to You; Thidwick the Big-Hearted Moose; The King's Stilts; Gertrude McFuzz; Did I Ever Tell You How Lucky You Are`);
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
2: Freyja; Frigg; Baldur=Balder=Baldr; Heimdall=Heimdallur; Tyr=Týr; Freyr=Frey; Hel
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
3: First quarter; Last quarter=Third quarter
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
1: Triangle; Square; Rectangle; Pentagon; Hexagon
2: Octagon; Rhombus=Diamond; Parallelogram; Trapezium=Trapezoid; Heptagon
3: Decagon; Nonagon=Enneagon; Kite; Dodecagon; Quadrilateral
4: Hendecagon=Undecagon; Tridecagon; Icosagon; Chiliagon; Myriagon; Megagon; Googolgon; Pentagram; Hexagram; Tetradecagon
no: Circle=Oval=Ellipse>That's round, no straight sides!;Cube=Pyramid=Sphere>That's 3D!`);
  Q('k-time-unit', 'science', 'Name a unit of time', `
1: Second; Minute; Hour; Day; Year
2: Week; Month; Decade; Century; Millisecond
3: Millennium; Fortnight; Microsecond; Nanosecond
4: Picosecond; Femtosecond; Attosecond; Zeptosecond; Jiffy; Aeon=Eon; Era; Epoch; Planck time; Lustrum; Olympiad; Sol; Shake; Leap year; Quarter; Semester; Sidereal day
no: Light year=Lightyear>That's a distance, not a time!`);

  // Answers are kept as plain text above; game.js turns them into lookup tables when a question is asked.
  window.UtlBank = { TOPICS, QS };
})();
