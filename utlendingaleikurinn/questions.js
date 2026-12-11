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
   Keep them kinda hard: few tier 1 answers, and a long tail of rare ones. */
(() => {
  const TOPICS = [
    { id: 'geo', name: 'Geography', ico: '🌍' },
    { id: 'animals', name: 'Animals', ico: '🦊' },
    { id: 'sport', name: 'Sport', ico: '⚽' },
    { id: 'food', name: 'Food', ico: '🍕' },
    { id: 'screen', name: 'Movies & games', ico: '🎮' },
    { id: 'music', name: 'Music', ico: '🎸' },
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
  Q('an-shark', 'animals', 'Name a kind of shark', `
1: Great white=White shark; Hammerhead; Whale shark; Tiger shark
2: Bull shark; Mako=Shortfin mako; Nurse shark; Basking shark; Blue shark; Greenland shark; Lemon shark; Blacktip; Oceanic whitetip=Whitetip; Reef shark; Megalodon
3: Thresher; Goblin shark; Sand tiger; Zebra shark; Leopard shark; Angel shark; Bamboo shark; Dogfish=Spiny dogfish; Porbeagle; Frilled shark; Megamouth; Cookiecutter; Wobbegong; Sawshark=Saw shark; Horn shark; Silky shark; Bonnethead; Sixgill; Sleeper shark; Lantern shark; Carpet shark; Epaulette shark
4: Dusky shark; Sandbar shark; Tope=School shark; Salmon shark; Gulper shark; Silvertip; Galapagos shark; Caribbean reef shark; Spinner shark; Blacknose shark; Swell shark; Catshark; Sevengill; Pyjama shark; Port Jackson shark
no: Stingray=Manta ray=Ray>Cousin of a shark, but not a shark!`);
  Q('an-flightless', 'animals', 'Name a bird that can\'t fly', `
1: Penguin; Ostrich; Emu; Kiwi
2: Cassowary; Rhea; Dodo; Kakapo; Emperor penguin; King penguin
3: Takahe; Weka; Great auk=Geirfugl; Moa; Elephant bird; Steamer duck; Flightless cormorant; Gentoo penguin; Adelie penguin; Chinstrap penguin; Macaroni penguin; Rockhopper penguin; Little penguin=Fairy penguin; African penguin; Galapagos penguin; Humboldt penguin
4: Inaccessible Island rail; Kagu
no: Chicken=Hen=Turkey=Peacock>It can flap up a little bit, so it CAN fly!`);
  Q('an-sea-mammal', 'animals', 'Name a mammal that lives in the sea', `
1: Whale; Dolphin; Seal; Orca=Killer whale
2: Sea lion; Walrus; Manatee; Sea otter; Narwhal; Beluga; Blue whale; Humpback whale=Humpback; Sperm whale; Porpoise; Polar bear
3: Dugong; Minke whale; Fin whale; Bowhead whale; Grey whale=Gray whale; Right whale; Pilot whale; Elephant seal; Leopard seal; Harp seal; Fur seal; Monk seal; Harbour seal=Harbor seal=Common seal; Grey seal=Gray seal; Bottlenose dolphin
4: Vaquita; Sei whale; Beaked whale; Hooded seal; Ringed seal; Bearded seal; Marine otter; Steller's sea cow; Weddell seal; Crabeater seal; Ross seal; Dall's porpoise; Bryde's whale; Risso's dolphin; Spinner dolphin; White-beaked dolphin
no: Shark=Fish=Octopus=Squid=Jellyfish=Crab>Not a mammal!`);
  Q('an-dog', 'animals', 'Name a dog breed', `
1: Labrador=Lab=Labrador retriever; Golden retriever; German shepherd; Poodle; Bulldog; Chihuahua; Husky=Siberian husky; Pug
2: Beagle; Dachshund=Sausage dog; Rottweiler; Boxer; Border collie; Dalmatian; Great Dane; Pomeranian; Shih Tzu; French bulldog=Frenchie; Yorkshire terrier=Yorkie; Corgi; Doberman; Cocker spaniel; Jack Russell; Pit bull; Chow chow; Saint Bernard=St Bernard; Greyhound; Maltese; Shiba Inu; Bichon frise; Cavalier King Charles spaniel=Cavalier; Samoyed; Akita; Collie; Icelandic sheepdog=Íslenskur fjárhundur; Labradoodle; Goldendoodle; Cockapoo
3: Bernese mountain dog; Newfoundland; Weimaraner; Vizsla; Whippet; Basset hound; Bloodhound; Shar pei; Alaskan malamute=Malamute; Bull terrier; Staffordshire bull terrier=Staffy; Australian shepherd; Schnauzer; Papillon; Pekingese; Afghan hound; Irish setter; Springer spaniel; West Highland terrier=Westie; Scottish terrier; Boston terrier; Lhasa apso; Havanese; Mastiff; Cane corso; Belgian malinois=Malinois; Bullmastiff; Great Pyrenees; Leonberger; Keeshond; Basenji; Dogo Argentino; Rhodesian ridgeback; Irish wolfhound; Borzoi; Saluki; Pointer; Sheltie=Shetland sheepdog; Old English sheepdog; Airedale; Bearded collie
4: Xoloitzcuintli; Komondor; Puli; Bergamasco; Lagotto Romagnolo; Otterhound; Azawakh; Sloughi; Mudi; Kooikerhondje; Norwegian lundehund; Finnish lapphund; Swedish vallhund; Tibetan mastiff; Chinook; Catahoula; Plott hound; Bedlington terrier; Dandie Dinmont; Skye terrier; Affenpinscher; Brussels griffon; Coton de Tulear; Thai ridgeback; Peruvian Inca orchid; Pumi; Nova Scotia duck tolling retriever=Toller
no: Wolf=Fox=Coyote=Dingo>A wild cousin, not a dog breed!`);
  Q('an-snake', 'animals', 'Name a kind of snake', `
1: Cobra; Python; Rattlesnake; Anaconda; Boa=Boa constrictor
2: King cobra; Black mamba=Mamba; Viper; Adder; Garter snake; Corn snake; Sea snake; Green mamba; Taipan; Grass snake; Copperhead; Cottonmouth=Water moccasin; Coral snake; Ball python=Royal python; Reticulated python; Burmese python; Kingsnake=King snake; Milk snake
3: Boomslang; Krait; Puff adder; Gaboon viper; Bushmaster; Fer-de-lance; Sidewinder; Tree snake; Hognose; Rat snake; Brown snake=Eastern brown snake; Tiger snake; Death adder; Inland taipan; Saw-scaled viper; Russell's viper; Pit viper; Vine snake; Whip snake; Racer; Bull snake; Gopher snake; Smooth snake; Egg-eating snake; Flying snake; Blind snake; Wolf snake
4: Eyelash viper; Rhinoceros viper; Horned viper; Asp; Titanoboa; Keelback; Kukri snake; Cat snake; Mangrove snake; File snake; Sunbeam snake; Pipe snake; Thread snake; Rinkhals; Massasauga
no: Slow worm=Slowworm>It looks like a snake, but it is a lizard with no legs!;Basilisk>Only in Harry Potter (the real basilisk is a lizard)!`);
  Q('an-marsupial', 'animals', 'Name a marsupial (an animal with a pouch)', `
1: Kangaroo; Koala
2: Wombat; Wallaby; Opossum=Possum; Tasmanian devil; Quokka; Sugar glider
3: Numbat; Bandicoot; Bilby; Quoll; Tree kangaroo; Tasmanian tiger=Thylacine; Cuscus; Wallaroo; Pademelon
4: Potoroo; Bettong; Antechinus; Dunnart; Marsupial mole; Monito del monte; Kowari; Kultarr; Planigale; Phascogale; Mulgara; Honey possum
no: Platypus=Echidna>It lays eggs, so it is not a marsupial!`);
  Q('an-primate', 'animals', 'Name a primate (monkeys, apes and their cousins)', `
1: Gorilla; Chimpanzee=Chimp; Orangutan; Baboon
2: Gibbon; Bonobo; Lemur; Mandrill; Capuchin; Howler monkey; Spider monkey; Macaque; Marmoset; Squirrel monkey; Human=Humans=People
3: Tamarin; Tarsier; Loris=Slow loris; Aye-aye; Colobus; Proboscis monkey; Siamang; Vervet; Gelada; Snub-nosed monkey; Uakari; Bushbaby=Galago; Rhesus monkey; Japanese macaque=Snow monkey; Barbary macaque; Langur; Woolly monkey; Night monkey=Owl monkey; Drill
4: Douc; Saki; Titi monkey; Patas monkey; Mangabey; Guenon; Talapoin; Indri; Sifaka; Potto; Angwantibo; Muriqui; Golden lion tamarin
no: Sloth>Slow, but not a primate!`);
  Q('an-insect', 'animals', 'Name an insect', `
1: Ant; Bee; Butterfly; Fly; Mosquito; Ladybug=Ladybird
2: Wasp; Beetle; Grasshopper; Cricket; Dragonfly; Moth; Cockroach; Termite; Flea; Louse=Lice; Bumblebee; Firefly; Hornet; Caterpillar; Stick insect; Praying mantis=Mantis; Housefly
3: Cicada; Earwig; Silverfish; Aphid; Weevil; Damselfly; Mayfly; Locust; Stag beetle; Dung beetle; Scarab; Bed bug; Horsefly; Gnat; Midge; Katydid; Lacewing; Caddisfly; Stink bug; Pond skater=Water strider; Hercules beetle; Goliath beetle; Bluebottle; Crane fly; Tsetse fly; Fruit fly; Sawfly; Thrips; Leaf insect; Hoverfly; Leafhopper
4: Stonefly; Scorpionfly; Antlion; Mole cricket; Assassin bug; Water boatman; Backswimmer; Whitefly; Scale insect; Mealybug; Snakefly; Dobsonfly; Rhinoceros beetle; Bombardier beetle; Click beetle; Tiger beetle; Weta; Lanternfly; Treehopper; Webspinner
no: Spider=Tarantula=Scorpion=Tick=Mite>8 legs: not an insect, it is an arachnid!;Centipede=Millipede=Woodlouse=Worm=Snail>Too many (or no) legs: not an insect!`);
  Q('an-cat', 'animals', 'Name a member of the cat family (wild or pet)', `
1: Lion; Tiger; Cheetah; Leopard
2: Jaguar; Lynx; Puma=Cougar=Mountain lion; Snow leopard; Black panther=Panther; House cat=Cat=Domestic cat; Bobcat; Persian; Siamese; Maine Coon; Sphynx
3: Ocelot; Serval; Caracal; Clouded leopard; Wildcat; Sand cat; Pallas's cat=Manul; Bengal; Ragdoll; British Shorthair; Norwegian Forest cat; Scottish Fold; Russian Blue; Abyssinian; Liger
4: Margay; Fishing cat; Jaguarundi; Black-footed cat; Rusty-spotted cat; Marbled cat; Kodkod; Oncilla; Andean cat; Flat-headed cat; African golden cat; Leopard cat; Jungle cat; Geoffroy's cat; Bay cat; Sabre-toothed cat=Sabretooth=Saber-toothed tiger=Smilodon; Tigon
no: Hyena>It looks a bit like one, but it is not in the cat family!;Catfish>Ha! That is a fish.`);
  Q('an-dino', 'animals', 'Name a dinosaur', `
1: Tyrannosaurus=T. rex=Trex=Tyrannosaurus rex; Triceratops; Velociraptor=Raptor; Stegosaurus; Brachiosaurus
2: Diplodocus; Spinosaurus; Ankylosaurus; Allosaurus; Parasaurolophus; Iguanodon; Apatosaurus; Brontosaurus; Pachycephalosaurus; Giganotosaurus; Carnotaurus; Dilophosaurus
3: Gallimimus; Compsognathus; Deinonychus; Utahraptor; Therizinosaurus; Baryonyx; Argentinosaurus; Oviraptor; Protoceratops; Corythosaurus; Maiasaura; Edmontosaurus; Styracosaurus; Microraptor; Troodon; Megalosaurus; Ceratosaurus; Mamenchisaurus; Kentrosaurus; Plateosaurus; Coelophysis; Albertosaurus; Dreadnoughtus; Patagotitan; Hadrosaurus; Pachyrhinosaurus; Suchomimus; Carcharodontosaurus; Euoplocephalus; Herrerasaurus; Archaeopteryx
4: Amargasaurus; Nigersaurus; Sinosauropteryx; Yutyrannus; Ouranosaurus; Minmi; Leaellynasaura; Muttaburrasaurus; Psittacosaurus; Shunosaurus; Stygimoloch; Dracorex; Lambeosaurus; Saurolophus; Giraffatitan; Sauroposeidon; Supersaurus; Barosaurus; Camarasaurus; Cryolophosaurus; Torvosaurus; Irritator; Majungasaurus; Tarbosaurus; Daspletosaurus; Gorgosaurus; Scelidosaurus; Hypsilophodon; Tenontosaurus; Nodosaurus; Edmontonia; Pentaceratops; Chasmosaurus; Centrosaurus; Kosmoceratops; Mapusaurus
no: Pterodactyl=Pteranodon=Quetzalcoatlus>A flying reptile, not a dinosaur!;Plesiosaur=Plesiosaurus=Mosasaurus=Mosasaur=Ichthyosaur>A sea reptile, not a dinosaur!;Dimetrodon>Older than the dinosaurs, and not one!;Indominus rex=Indoraptor>Only in the movies!;Mammoth>A mammal from the ice age, not a dinosaur!`);
  Q('an-horse', 'animals', 'Name a horse breed', `
1: Icelandic horse=Icelandic=Islenski hesturinn=Islenskur hestur; Arabian; Shetland pony=Shetland; Mustang
2: Thoroughbred; Clydesdale; Shire; Friesian; Appaloosa; Quarter horse; Lipizzaner=Lipizzan; Andalusian
3: Percheron; Haflinger; Welsh pony=Welsh cob; Fjord horse=Norwegian fjord; Paint horse; Morgan; Tennessee walking horse; Hanoverian; Trakehner; Connemara; Exmoor pony; Dartmoor pony; Falabella; Akhal-Teke; Belgian draft; Standardbred; Gypsy vanner=Vanner; Lusitano; Paso Fino; Highland pony; Mongolian horse; Przewalski's horse
4: Marwari; Knabstrupper; Faroese pony; Gotland pony; Konik; Noriker; Suffolk punch; Cleveland bay; Holsteiner; Oldenburg; Selle Français; Camargue; Brumby; Criollo; Kathiawari; Kladruber; Shagya; Barb
no: Zebra=Donkey=Mule>Horse family, but not a horse breed!`);
  Q('an-raptor', 'animals', 'Name a bird of prey', `
1: Eagle; Hawk; Falcon; Owl
2: Vulture; Condor; Osprey; Buzzard; Kestrel; Peregrine falcon=Peregrine; Bald eagle; Golden eagle; Gyrfalcon=Fálki; Kite; Harrier; Snowy owl; Barn owl
3: Harpy eagle; Secretary bird; Merlin=Smyrill; Goshawk; Sparrowhawk; White-tailed eagle=Sea eagle=Haförn; Eagle owl; Caracara; Hobby; Lammergeier=Bearded vulture; Red kite; Short-eared owl=Brandugla
4: Philippine eagle; Steller's sea eagle; Saker falcon; Lanner falcon; Honey buzzard; Snail kite; Black kite; Griffon vulture; Egyptian vulture; King vulture; Turkey vulture; Martial eagle; Crowned eagle; Bateleur; Long-eared owl; Tawny owl; Great grey owl; Burrowing owl; Elf owl; Laughing falcon
no: Raven=Crow=Hrafn>Clever, but not a bird of prey!`);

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
  Q('sp-ball', 'sport', 'Name a sport with "ball" in its name', `
1: Football; Basketball; Volleyball; Handball; Baseball
2: Softball; Dodgeball; Netball; Paintball; Pickleball; Floorball; Beach volleyball; Kickball; Racquetball; American football
3: Korfball; Wallyball; Goalball; Punchball; Stickball; Speedball; Gaelic football; Australian rules football=Aussie rules; Flag football; Wheelchair basketball; Sitting volleyball; Eight-ball=8-ball=8 ball pool
4: Fistball=Faustball; Tchoukball; Bossaball; Teqball; Spikeball; Kin-Ball=Kinball; Cycle ball=Cycleball; Canadian football
no: Tennis=Golf=Hockey=Rugby=Cricket=Snooker=Pool=Polo=Bowling>Played with a ball, but there is no "ball" in the name!;Pinball>Fun, but not a sport!`);
  Q('sp-martial', 'sport', 'Name a martial art or fighting sport', `
1: Karate; Judo; Boxing; Taekwondo; Kung fu
2: Wrestling; MMA=Mixed martial arts; Jiu-jitsu=Jujitsu=Brazilian jiu-jitsu=BJJ; Kickboxing; Muay Thai=Thai boxing; Fencing; Sumo; Aikido; Krav Maga
3: Kendo; Capoeira; Wing Chun; Tai chi; Glíma; Sambo; Savate; Hapkido; Jeet Kune Do; Silat=Pencak silat; Kyokushin; Shotokan; Escrima=Eskrima=Arnis=Kali; Kalaripayattu; Systema; Iaido; Kyudo; Sanda=Sanshou; Lethwei; Ninjutsu; Greco-Roman wrestling; Freestyle wrestling; Bare-knuckle boxing; Lucha libre
4: Bartitsu; Pankration; Vovinam; Bando; Krabi krabong; Shuai jiao; Catch wrestling; Schwingen; Ssireum; Kurash; Oil wrestling; Laamb; Dambe; Bokator; Hwa rang do; Naginata
no: Sword fighting>Try the sport's name, like fencing or kendo!`);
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
  Q('fd-cheese', 'food', 'Name a type of cheese', `
1: Cheddar; Mozzarella; Parmesan=Parmigiano=Parmigiano Reggiano; Brie; Gouda; Feta
2: Camembert; Blue cheese; Emmental=Swiss cheese=Emmentaler; Edam; Ricotta; Cream cheese; Halloumi; Gorgonzola; Mascarpone; Cottage cheese; Stilton; Goat cheese=Chevre; Roquefort; Monterey Jack; American cheese; Manchego; Gruyère; Provolone; Pecorino; Burrata
3: Havarti; Jarlsberg; Red Leicester; Wensleydale; Comté; Raclette; Fontina; Paneer; Colby; Port Salut; Pepper jack; Leerdammer; Grana Padano; Taleggio; Asiago; Danish blue; Limburger; Munster; Stracciatella; Queso fresco; Cotija; Boursin; Philadelphia; Brunost=Brown cheese=Mysuostur; Maasdam; Double Gloucester; Lancashire; Caerphilly; Babybel; Quark
4: Skyr; Époisses; Reblochon; Tomme; Morbier; Kashkaval; Oaxaca; Casu marzu; Vacherin; Appenzeller; Tête de Moine; Cantal; Saint-Nectaire; Mimolette; Beaufort; Idiazabal; Mahon; Cabrales; Gamalost; Västerbotten; Kefalotyri; Graviera; Manouri; Mizithra; Labneh; Akkawi; Bryndza; Oscypek; Pont-l'Évêque; Livarot; Langres`);
  Q('fd-pasta', 'food', 'Name a type of pasta', `
1: Spaghetti; Penne; Macaroni; Lasagne=Lasagna; Fusilli; Ravioli
2: Tagliatelle; Fettuccine; Linguine; Farfalle=Bow tie; Rigatoni; Tortellini; Gnocchi; Cannelloni; Conchiglie=Shells; Orzo; Vermicelli
3: Pappardelle; Orecchiette; Ziti; Bucatini; Tortiglioni; Gemelli; Cavatappi; Ditalini; Capellini=Angel hair; Rotini; Paccheri; Agnolotti; Fregola; Trofie; Radiatori; Campanelle; Stelline; Anelli; Mafaldine; Lumache; Manicotti; Cappelletti; Tortelloni
4: Strozzapreti; Pici; Bigoli; Casarecce; Garganelli; Cavatelli; Malloreddus; Corzetti; Lorighittas; Fileja; Busiate; Scialatielli; Tajarin; Calamarata; Pastina; Acini di pepe; Gramigna; Candele; Quadrucci; Culurgiones
no: Noodles=Ramen=Udon>Noodles, but not Italian pasta!;Pesto=Bolognese=Carbonara>That is a sauce!`);
  Q('fd-spice', 'food', 'Name a herb or spice', `
1: Black pepper=Pepper; Cinnamon; Basil; Oregano; Garlic; Chili=Chilli=Chili powder; Paprika; Ginger
2: Parsley; Thyme; Rosemary; Mint; Dill; Coriander=Cilantro; Cumin; Turmeric; Nutmeg; Cloves=Clove; Vanilla; Saffron; Curry powder=Curry; Sage; Chives; Bay leaf; Cardamom; Cayenne=Cayenne pepper; Mustard seed
3: Star anise; Anise=Aniseed; Fennel seed=Fennel; Tarragon; Marjoram; Lemongrass; Allspice; Sumac; Za'atar; Garam masala; Fenugreek; Caraway; Sesame=Sesame seeds; Poppy seed; Juniper=Juniper berries; Horseradish; Wasabi; Chervil; Lovage; Celery seed; Five spice; Mace; Lime leaves=Kaffir lime leaves; Curry leaves; Ras el hanout; Herbes de Provence; White pepper; Sichuan pepper=Szechuan pepper; Smoked paprika
4: Asafoetida; Nigella seeds=Nigella; Ajwain; Grains of paradise; Galangal; Annatto; Mahleb; Epazote; Savory; Borage; Sorrel; Angelica=Hvönn; Hyssop; Long pepper; Amchur; Black cardamom; Shiso; Tonka bean; Liquorice root=Licorice root; Arctic thyme=Blóðberg
no: Salt>Salt is a mineral, not a herb or spice!;Sugar>Not a spice!;Ketchup=Mayo=Mustard>That is a sauce!`);
  Q('fd-nut', 'food', 'Name a nut', `
1: Peanut; Almond; Walnut; Cashew; Hazelnut
2: Pistachio; Pecan; Macadamia; Brazil nut; Coconut; Chestnut; Pine nut
3: Acorn; Beech nut; Kola nut; Candlenut; Tiger nut; Hickory nut; Butternut; Betel nut=Areca nut; Ginkgo nut; Shea nut
4: Pili nut; Baru nut; Bunya nut; Mongongo; Sapucaia; Paradise nut; Breadnut; Heartnut; Chinquapin
no: Nutmeg>A spice, not a nut!;Doughnut=Donut>Ha! Nice try.;Water chestnut>That is a vegetable!`);
  Q('fd-berry', 'food', 'Name a berry (on a bush, or a "berry" to a botanist)', `
1: Strawberry=Jarðarber; Blueberry=Bláber; Raspberry=Hindber; Blackberry
2: Cranberry; Gooseberry; Blackcurrant=Black currant=Sólber; Redcurrant=Red currant=Rifsber; Elderberry; Lingonberry=Cowberry=Týtuber; Goji berry=Goji; Açaí; Mulberry; Bilberry=Aðalbláber; Crowberry=Krækiber
3: Cloudberry; Huckleberry; Boysenberry; Loganberry; Sea buckthorn; Juniper berry; Rowan berry=Rowanberry=Reyniber; Chokeberry=Aronia; Barberry; Salmonberry; Dewberry; Tayberry; Honeyberry=Haskap; Saskatoon=Serviceberry; Whitecurrant=White currant; Jostaberry; Cape gooseberry=Physalis; Wineberry; Thimbleberry; Marionberry
4: Grape; Banana; Tomato; Kiwi=Kiwifruit; Avocado; Eggplant=Aubergine; Chili pepper; Watermelon; Pumpkin; Cucumber; Persimmon; Guava; Pomegranate
no: Cherry=Plum=Peach>A stone fruit, not a berry!`);
  Q('fd-italian', 'food', 'Name an Italian dish or food', `
1: Pizza; Pasta; Lasagne=Lasagna; Spaghetti bolognese=Bolognese; Risotto; Tiramisu
2: Gelato; Carbonara; Bruschetta; Gnocchi; Ravioli; Focaccia; Minestrone; Panna cotta; Calzone; Pesto; Ciabatta; Prosciutto; Salami; Mozzarella; Parmesan; Arancini; Cannoli; Caprese=Caprese salad; Antipasto=Antipasti; Polenta; Panini=Panino; Biscotti; Panettone; Espresso; Cappuccino; Tortellini; Margherita=Pizza margherita
3: Osso buco=Ossobuco; Saltimbocca; Carpaccio; Cacio e pepe; Amatriciana; Puttanesca; Parmigiana=Eggplant parmesan; Vitello tonnato; Porchetta; Piadina; Affogato; Granita; Zabaglione; Fritto misto; Ribollita; Pasta e fagioli; Stracciatella; Burrata; Mortadella; Pancetta; Cotoletta; Supplì; Crostini; Grissini; Amaretti; Sfogliatella; Zeppole; Cassata; Semifreddo; Cantucci; Limoncello; Aglio e olio; Alfredo; Frittata; Vongole=Spaghetti alle vongole
4: Bagna cauda; Vincisgrassi; Pizzoccheri; Panzanella; Pappa al pomodoro; Caponata; Cacciucco; Bottarga; Bresaola; Lardo; Nduja; Torrone; Pandoro; Bomboloni; Maritozzo; Babà; Pastiera; Panforte; Ricciarelli; Struffoli; Tigelle; Gnudi; Canederli; Pasta alla Norma=Alla Norma; Lampredotto; Arrosticini; Risi e bisi; Sarde in saor; Baccalà; Fegato alla veneziana; Panelle; Sfincione
no: Pepperoni pizza=Hawaiian pizza=Pineapple pizza>That one was made in America (or Canada), not Italy!`);
  Q('fd-japan', 'food', 'Name a Japanese food or dish', `
1: Sushi; Ramen; Tempura; Miso soup=Miso; Sashimi
2: Udon; Soba; Teriyaki; Onigiri; Gyoza; Tonkatsu=Katsu; Mochi; Edamame; Yakitori; Bento; Wasabi; Matcha; Japanese curry=Katsu curry; Nigiri; Maki; Nori=Seaweed; Takoyaki; Okonomiyaki; Dorayaki; Teppanyaki; Sukiyaki; Shabu-shabu
3: Taiyaki; Karaage; Donburi; Katsudon; Oyakodon; Gyudon; Unagi; Natto; Tamagoyaki; Dango; Yakisoba; Tonkotsu; Chawanmushi; Nikujaga; Oden; Agedashi tofu; Wagyu; Kobe beef; Furikake; Ponzu; Panko; Umeboshi; Senbei; Wagashi; Melonpan=Melon pan; Omurice; Temaki=Hand roll; Inari=Inarizushi; Chirashi; Kaiseki; Yakiniku; Kushikatsu; Nabe=Hot pot; Tsukemen; Daifuku; Kakigori; Anpan; Mentaiko; Ikura; Uni; Gari=Pickled ginger; Tofu
4: Monjayaki; Okayu; Ochazuke; Kinpira; Hijiki; Kombu; Katsuobushi=Bonito flakes; Shirasu; Fugu; Zaru soba; Tororo; Yokan; Warabimochi; Imagawayaki; Karinto; Tsukudani; Narezushi; Takikomi gohan; Hiyashi chuka
no: Kimchi=Bibimbap=Bulgogi>That one is from Korea!;Dim sum=Spring roll=Chow mein=Fried rice>That one is from China!`);
  Q('fd-veg', 'food', 'Name a vegetable', `
1: Carrot; Potato; Broccoli; Cucumber; Lettuce; Onion; Corn=Sweetcorn; Tomato
2: Cabbage; Cauliflower; Peas=Pea; Spinach; Bell pepper=Pepper=Paprika; Celery; Garlic; Pumpkin; Zucchini=Courgette; Eggplant=Aubergine; Beetroot=Beet; Kale; Radish; Leek; Asparagus; Sweet potato; Mushroom; Green beans=Beans; Brussels sprouts=Sprouts; Turnip; Swede=Rutabaga=Rófa; Artichoke
3: Parsnip; Okra; Fennel; Bok choy=Pak choi; Chard=Swiss chard; Kohlrabi; Rocket=Arugula; Watercress; Endive; Radicchio; Shallot; Spring onion=Scallion=Green onion; Butternut squash=Squash; Yam; Cassava=Manioc=Yuca; Taro; Celeriac; Jerusalem artichoke; Daikon; Lotus root; Bamboo shoots; Bean sprouts; Mangetout=Snow peas; Sugar snap peas; Edamame; Chickpea; Lentil; Rhubarb=Rabarbari; Horseradish; Ginger; Jicama; Romanesco; Collard greens; Mustard greens; Water chestnut; Chicory; Broad bean=Fava bean; Avocado
4: Salsify; Samphire; Celtuce; Kai lan; Choy sum; Tatsoi; Mizuna; Oca; Ulluco; Chayote; Bitter melon=Bitter gourd; Cardoon; Fiddlehead; Nettle; Purslane; Malanga; Burdock; Skirret; Scorzonera; Lamb's lettuce=Mache; Ramps=Wild garlic; Dandelion greens; Sea kale`);
  Q('fd-bread', 'food', 'Name a type of bread', `
1: Baguette; White bread; Pita; Naan; Bagel; Toast
2: Ciabatta; Focaccia; Sourdough; Brioche; Rye bread=Rye; Rúgbrauð; Flatkaka; Tortilla; Pretzel; Flatbread; Garlic bread; Wholemeal=Whole wheat=Brown bread; Cornbread; Banana bread; Bun; Bread roll=Roll; Hot dog bun; Burger bun=Hamburger bun
3: Pumpernickel; Challah; Chapati; Roti; Paratha; Soda bread; Matzo=Matzah; Injera; Lavash; Laufabrauð=Leaf bread; English muffin; Crumpet; Scone; Croissant; Panettone; Stollen; Pain de mie; Fougasse; Grissini=Breadsticks; Arepa; Bao=Bao bun; Mantou; Milk bread; Pandesal; Puri; Bhatura; Kulcha; Crispbread=Knackebrod; Multigrain; Spelt bread; Bloomer; Cob; Farl; Bap
4: Hverabrauð=Geyser bread; Pão de queijo; Simit; Khachapuri; Lefse; Pulla; Bolillo; Piadina; Pide; Barbari; Sangak; Tunnbröd; Limpa; Vollkornbrot; Kaiser roll; Zopf; Bammy; Johnnycake; Anadama; Sally Lunn; Bara brith; Barmbrack; Stottie; Pane carasau
no: Cake>Close, but a cake is not bread!`);
  Q('fd-fastfood', 'food', 'Name a fast food chain', `
1: McDonald's=McDonalds; Burger King; KFC=Kentucky Fried Chicken; Subway; Domino's=Dominos
2: Pizza Hut; Taco Bell; Wendy's; Five Guys; Starbucks; Dunkin'=Dunkin Donuts; Popeyes; Chick-fil-A; Papa John's; Shake Shack; In-N-Out; Chipotle; Tim Hortons; Krispy Kreme; Nando's; Metro; Serrano; Hamborgarabúllan=Búllan; Hlöllabátar=Hlölli
3: Arby's; Jollibee; Sonic; Carl's Jr; Hardee's; Jack in the Box; Little Caesars; Panda Express; Whataburger; Dairy Queen; White Castle; Culver's; Wingstop; Max Burgers=Max; Greggs; Pret a Manger=Pret; Wagamama; Itsu; Leon; Panera; Raising Cane's; Steak 'n Shake; Hesburger; Nonnabiti; Bæjarins beztu=Bæjarins beztu pylsur; Lemon
4: Bojangles; Zaxby's; Church's; El Pollo Loco; Krystal; Checkers; Jimmy John's; Firehouse Subs; Jersey Mike's; Wienerschnitzel; Long John Silver's; Pollo Campero; Telepizza; Quick; Del Taco`);
  Q('fd-tropical', 'food', 'Name a tropical fruit', `
1: Banana; Mango; Pineapple; Coconut; Papaya=Pawpaw
2: Passion fruit; Guava; Lychee; Dragon fruit=Pitaya; Avocado; Star fruit=Carambola; Jackfruit; Durian; Lime; Kiwi
3: Rambutan; Mangosteen; Longan; Soursop=Guanabana; Cherimoya=Custard apple; Tamarind; Breadfruit; Plantain; Feijoa; Ackee; Sapodilla; Snake fruit=Salak; Acerola; Lulo; Noni; Cupuaçu; Açaí; Jabuticaba; Physalis
4: Langsat; Santol; Duku; Marang; Cempedak; Bilimbi; Rose apple=Wax apple=Jambu; Mamey sapote=Mamey; Black sapote; Canistel; Miracle fruit; Pulasan; Abiu; Ice cream bean; Monstera deliciosa; Kepel; Kiwano=Horned melon; Atemoya; Sugar apple=Sweetsop; Calamansi
no: Apple=Pear=Cherry=Plum=Strawberry=Blueberry>Tasty, but not tropical!`);

  /* ---------------- Movies & games ---------------- */
  Q('sc-pixar', 'screen', 'Name a Pixar movie', `
1: Toy Story; Cars; Finding Nemo; Inside Out; Up; Coco; The Incredibles=Incredibles
2: Toy Story 2; Toy Story 3; Toy Story 4; Toy Story 5; Monsters Inc=Monsters, Inc.; Ratatouille; WALL-E=Wall e; Brave; Finding Dory; Incredibles 2; Cars 2; Cars 3; Inside Out 2; Luca; Turning Red; Soul; Elemental; Monsters University
3: A Bug's Life=Bugs Life; The Good Dinosaur=Good Dinosaur; Onward; Lightyear; Elio; Hoppers
no: Shrek=Madagascar=Kung Fu Panda=How to Train Your Dragon>That is DreamWorks, not Pixar!;Frozen=Moana=Zootopia=Encanto=Tangled=The Lion King=Lion King=Wish>That is Disney, but not Pixar!;Minions=Despicable Me=Sing>That is Illumination, not Pixar!`);
  Q('sc-console', 'screen', 'Name a video game console', `
1: PlayStation=PS1; PlayStation 5=PS5; PlayStation 4=PS4; Nintendo Switch=Switch; Xbox
2: Nintendo Switch 2=Switch 2; Xbox One; Xbox 360; Xbox Series X=Series X; Xbox Series S=Series S; PlayStation 3=PS3; PlayStation 2=PS2; Wii; Wii U; Nintendo 64=N64; GameCube; Game Boy; Nintendo DS=DS; Nintendo 3DS=3DS; Steam Deck; PSP=PlayStation Portable; Game Boy Advance=GBA; NES=Nintendo Entertainment System; SNES=Super Nintendo
3: PS Vita=PlayStation Vita; Mega Drive=Sega Genesis=Genesis=Sega Mega Drive; Dreamcast; Sega Saturn=Saturn; Master System; Game Gear; Atari 2600=Atari; Game Boy Color; Nintendo 2DS=2DS; Switch Lite; Meta Quest=Oculus Quest=Quest; Famicom
4: Virtual Boy; Neo Geo; TurboGrafx-16=PC Engine; Atari Jaguar=Jaguar; Atari Lynx=Lynx; 3DO; Ouya; Intellivision; ColecoVision; Magnavox Odyssey=Odyssey; Sega CD; 32X; Game & Watch=Game and Watch; DSi; WonderSwan; N-Gage; Pippin; Steam Machine; ROG Ally; Playdate; Evercade; Analogue Pocket; Vectrex; CD-i; PlayStation Portal
no: PC=Computer=Laptop=iPad=Phone>You can play games on it, but it is not a console!`);
  Q('sc-mario', 'screen', 'Name a character from the Mario games', `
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
  Q('sc-minecraft', 'screen', 'Name a mob in Minecraft', `
1: Creeper; Zombie; Skeleton; Enderman; Spider; Pig; Cow; Sheep; Chicken; Villager
2: Ender Dragon; Wither; Witch; Slime; Blaze; Ghast; Iron Golem; Wolf=Dog; Cat; Horse; Axolotl; Bee; Warden; Phantom; Drowned; Piglin; Zombified Piglin=Zombie Pigman; Squid; Fox; Panda; Polar Bear; Parrot; Rabbit; Llama; Snow Golem; Pillager; Wither Skeleton; Zombie Villager; Cave Spider; Magma Cube; Goat; Frog; Turtle; Dolphin; Camel; Sniffer; Armadillo; Allay; Silverfish; Bat
3: Husk; Stray; Shulker; Guardian; Elder Guardian; Endermite; Hoglin; Strider; Breeze; Ocelot; Donkey; Mule; Mooshroom; Cod; Salmon; Pufferfish; Tropical Fish; Wandering Trader; Evoker; Vindicator; Vex; Ravager; Piglin Brute; Glow Squid; Tadpole; Bogged; Creaking; Happy Ghast; Copper Golem; Trader Llama
4: Zoglin; Illusioner; Skeleton Horse; Zombie Horse; Giant; Ghastling; Nautilus; Zombie Nautilus; Parched; Camel Husk; Killer Bunny
no: Steve=Alex>That is the player, not a mob!;Herobrine>Only a legend!`);
  Q('sc-marvel', 'screen', 'Name a Marvel superhero', `
1: Spider-Man=Spiderman; Iron Man; Captain America; Thor; Hulk; Black Panther
2: Black Widow; Hawkeye; Doctor Strange=Dr Strange; Ant-Man; Wolverine; Deadpool; Captain Marvel; Scarlet Witch=Wanda; Vision; Falcon; Winter Soldier=Bucky; Star-Lord; Groot; Rocket=Rocket Raccoon; Gamora; Drax; Shang-Chi; Ms. Marvel=Kamala Khan; Moon Knight; Daredevil; Storm; Cyclops; Jean Grey; Professor X; Wasp; Nick Fury; War Machine; Silver Surfer; Mister Fantastic=Mr Fantastic; Invisible Woman; Human Torch; The Thing=Thing; She-Hulk; Ghost Rider; Miles Morales; Spider-Gwen=Gwen Stacy=Ghost-Spider; Loki; Venom
3: Nova; Quicksilver; Gambit; Rogue; Beast; Iceman; Colossus; Nightcrawler; Jubilee; Kitty Pryde=Shadowcat; Psylocke; Cable; Domino; Blade; Punisher; Luke Cage; Iron Fist; Jessica Jones; Squirrel Girl; Black Bolt; Medusa; Adam Warlock; Mantis; Nebula; Yondu; Valkyrie; Okoye; Shuri; Wong; Kate Bishop; Yelena Belova=Yelena; America Chavez; Echo; Hercules; Sentry; Silk; Spider-Woman; Captain Britain; Namor; Elektra; Moon Girl; US Agent; Red Guardian; Ironheart; X-23=Laura Kinney; Phoenix; Emma Frost
4: Polaris; Havok; Wiccan; Hulkling; Bishop; Banshee; Sunfire; Dazzler; Forge; Magik; Wolfsbane; Cannonball; Multiple Man; Nighthawk; Hellcat; Tigra; Darkhawk; Quasar; Moondragon; Starfox; Power Man; White Tiger; Patriot
no: Batman=Superman=Wonder Woman=Flash=Aquaman=Green Lantern=Robin>That is DC, not Marvel!;Thanos=Magneto=Ultron=Green Goblin=Red Skull>A villain!`);
  Q('sc-starwars', 'screen', 'Name a Star Wars character', `
1: Luke Skywalker=Luke; Darth Vader=Vader=Anakin Skywalker=Anakin; Yoda; Han Solo=Han; Princess Leia=Leia; Chewbacca=Chewie; R2-D2=R2D2; C-3PO=C3PO; Obi-Wan Kenobi=Obi-Wan=Kenobi
2: Grogu=Baby Yoda; The Mandalorian=Mando=Din Djarin; Boba Fett; Palpatine=Emperor Palpatine=Darth Sidious=The Emperor; Kylo Ren=Ben Solo; Rey; Finn; Poe Dameron=Poe; BB-8=BB8; Darth Maul=Maul; Jabba the Hutt=Jabba; Lando=Lando Calrissian; Padmé=Padmé Amidala; Mace Windu; Count Dooku=Dooku; Qui-Gon Jinn=Qui-Gon; Jar Jar Binks=Jar Jar; General Grievous=Grievous; Ahsoka=Ahsoka Tano; Jango Fett; Rose Tico; Snoke; Captain Phasma=Phasma; General Hux=Hux; Admiral Ackbar=Ackbar; Wicket
3: Cassian Andor=Andor; Jyn Erso; K-2SO; Chirrut Imwe; Saw Gerrera; Krennic; Tarkin=Grand Moff Tarkin; Bo-Katan; Cara Dune; Moff Gideon; Greef Karga; IG-11; Fennec Shand; Cad Bane; Hera Syndulla=Hera; Kanan Jarrus=Kanan; Ezra Bridger=Ezra; Sabine Wren=Sabine; Zeb; Chopper; Thrawn; Asajj Ventress=Ventress; Savage Opress; Captain Rex=Rex; Commander Cody=Cody; Hondo Ohnaka; Nien Nunb; Wedge Antilles=Wedge; Bossk; IG-88; Greedo; Watto; Sebulba; Shmi Skywalker; Owen Lars; Beru Lars; Bail Organa; Mon Mothma; Admiral Holdo=Holdo; Maz Kanata; Babu Frik; Qi'ra; Tobias Beckett; Kuiil; Plo Koon; Kit Fisto; Aayla Secura; Cal Kestis; Omega; Hunter; Wrecker; Crosshair; Luthen Rael=Luthen; Baylan Skoll
4: Biggs Darklighter; Dengar; Zorii Bliss; Unkar Plutt; Baze Malbus; Bodhi Rook; Galen Erso; Enfys Nest; Dryden Vos; L3-37; Peli Motto; Migs Mayfeld; Tech; Echo; Fives; Ki-Adi-Mundi; Shaak Ti; Luminara Unduli; Barriss Offee; Cere Junda; Merrin; Greez; BD-1; Second Sister; Shin Hati; Morgan Elsbeth; Osha; Qimir; Dedra Meero; Syril Karn; Kino Loy; Bix Caleen; Jannah; Lor San Tekka; Max Rebo; Salacious Crumb; Bib Fortuna; Oola; Admiral Piett; Jod Na Nawood; SM-33
no: Stormtrooper=Ewok=Jawa=Wookiee>That is a kind of soldier or creature: name one character!;Spock=Kirk>That is Star Trek, not Star Wars!`);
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
  Q('mu-instrument', 'music', 'Name a musical instrument', `
1: Guitar; Piano; Drums; Violin; Flute
2: Trumpet; Saxophone=Sax; Cello; Clarinet; Bass guitar=Bass; Ukulele; Harp; Trombone; Keyboard; Recorder; Tuba; Harmonica; Xylophone; Accordion; Banjo; Double bass=Upright bass=Contrabass; Viola; Oboe; French horn=Horn; Triangle; Tambourine; Bagpipes; Organ; Synthesizer=Synth; Electric guitar; Cymbals; Maracas
3: Bassoon; Piccolo; Glockenspiel; Marimba; Vibraphone; Timpani; Harpsichord; Mandolin; Sitar; Didgeridoo; Bongos; Congas; Castanets; Steel drum=Steelpan; Kazoo; Ocarina; Cornet; Euphonium; Sousaphone; Lute; Lyre; Pan flute=Panpipes; Bugle; Djembe; Cajon; Tabla; Melodica; Theremin; Celesta; Cowbell; Gong; Snare drum; Bass drum; Kalimba; Koto; Shamisen; Balalaika; Zither; Dulcimer; Hurdy-gurdy; Erhu; Bodhran; Washboard; Jaw harp; Tin whistle=Penny whistle
4: Langspil; Hardanger fiddle; Nyckelharpa; Kantele; Oud; Bouzouki; Charango; Sarod; Veena; Shakuhachi; Guzheng; Pipa; Duduk; Mbira; Kora; Shofar; Serpent; Ophicleide; Contrabassoon; Cor anglais=English horn; Flugelhorn; Alphorn; Handpan=Hang drum; Crwth; Cimbalom; Udu; Talking drum; Tanpura; Sarangi; Morin khuur; Taiko; Bandoneon; Concertina; Harmonium; Clavichord; Ondes Martenot; Stylophone; Keytar; Otamatone; Vuvuzela
no: Microphone=Speaker=Voice>Not an instrument (well, maybe your voice)!`);
  Q('mu-genre', 'music', 'Name a kind (genre) of music', `
1: Pop; Rock; Rap; Hip hop; Jazz; Classical; Country
2: Metal=Heavy metal; Punk; Blues; Reggae; R&B=RnB; EDM=Electronic; Techno; House; Disco; Funk; Soul; Indie; K-pop; Folk; Gospel; Opera; Dubstep; Trap; Reggaeton; Grunge; Rock and roll; Alternative; Lo-fi; Drill
3: Ska; Drum and bass=DnB; Trance; Afrobeats; Salsa; Samba; Bossa nova; Flamenco; Tango; Swing; Bluegrass; Emo; Hard rock; Psychedelic; Synthwave; Ambient; UK garage=Garage; Grime; Dancehall; Motown; J-pop; Phonk; Hyperpop; Shoegaze; New wave; Post-punk; Prog rock=Progressive rock; Industrial; Death metal; Black metal; Thrash metal; Nu metal; Glam rock; Soft rock; Eurodance; Chiptune; Bachata; Merengue; Cumbia; Afrobeat; Calypso; Soca; Bhangra; Fado; Polka; Yodel; Barbershop; A cappella; Doo-wop; Big band; Bebop; Ragtime; Baroque; Gregorian chant; Musicals=Musical theatre; Lullaby
4: Vaporwave; Math rock; Krautrock; Zydeco; Klezmer; Rebetiko; Amapiano; Gqom; Baile funk; Forró; Sertanejo; Corrido; Mariachi; Ranchera; Gamelan; Enka; City pop; Rímur; Joik; Schlager; Chanson; Gabber; Hardstyle; Jungle; Breakbeat; Trip hop; Darkwave; Doom metal; Stoner rock; Djent; Screamo; Yacht rock; Surf rock; Rockabilly; Psychobilly; Northern soul; Acid jazz; Free jazz; Dixieland; Sea shanty=Shanty; Highlife; Qawwali`);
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
  Q('mu-composer', 'music', 'Name a classical composer', `
1: Mozart; Beethoven; Bach
2: Vivaldi; Chopin; Tchaikovsky; Handel; Haydn; Schubert; Brahms; Wagner; Verdi; Debussy; Strauss; Liszt; Grieg; Mahler; Puccini; Rachmaninoff; Stravinsky; Pachelbel
3: Dvořák; Rossini; Mendelssohn; Schumann; Ravel; Satie; Holst; Elgar; Sibelius; Prokofiev; Shostakovich; Saint-Saëns; Bizet; Purcell; Paganini; Gershwin; Bernstein; Copland; Vaughan Williams; Mussorgsky; Rimsky-Korsakov; Berlioz; Bruckner; Telemann; Monteverdi; Philip Glass; John Williams; Hans Zimmer; Ennio Morricone=Morricone; Offenbach; Smetana; Albinoni; Corelli; Scarlatti; Orff; Gounod; Fauré; Borodin; Khachaturian; Arvo Pärt; Jón Leifs; Hildur Guðnadóttir; Jóhann Jóhannsson; Anna Þorvaldsdóttir; Clara Schumann; Hildegard von Bingen; Einaudi; Max Richter
4: Tallis; Byrd; Palestrina; Josquin; Lully; Rameau; Couperin; Gluck; Salieri; Boccherini; Weber; Donizetti; Bellini; Franck; Janáček; Nielsen; Scriabin; Glinka; Respighi; Mascagni; Poulenc; Messiaen; Boulez; Stockhausen; John Cage; Steve Reich; Schoenberg; Berg; Webern; Hindemith; Bartók; Kodály; Britten; Delius; Ives; Górecki; Penderecki; Takemitsu; Villa-Lobos; Piazzolla; Sveinbjörn Sveinbjörnsson; Páll Ísólfsson; Jón Nordal
no: Elvis=Michael Jackson=Taylor Swift>Famous, but not a classical composer!`);
  Q('mu-xmas', 'music', 'Name a Christmas song', `
1: Jingle Bells; Silent Night=Heims um ból=Stille Nacht; All I Want for Christmas Is You; Last Christmas; Rudolph the Red-Nosed Reindeer=Rudolph=Rudolf; White Christmas
2: Let It Snow; Feliz Navidad; Jingle Bell Rock; Santa Claus Is Coming to Town; Deck the Halls; We Wish You a Merry Christmas; Frosty the Snowman=Snæfinnur snjókarl; Winter Wonderland; Rockin' Around the Christmas Tree; Joy to the World; O Holy Night; Little Drummer Boy; Do They Know It's Christmas; Driving Home for Christmas; Santa Tell Me; Mistletoe; Underneath the Tree; It's Beginning to Look a Lot Like Christmas; Snowman; Wonderful Christmastime; Happy Xmas (War Is Over)=Happy Xmas; Fairytale of New York; Merry Christmas Everyone; Have Yourself a Merry Little Christmas; Santa Baby; Sleigh Ride; Away in a Manger; Hark the Herald Angels Sing; O Come All Ye Faithful; The Twelve Days of Christmas=12 Days of Christmas; Carol of the Bells; Jólahjól; Ég hlakka svo til
3: Silver Bells; God Rest Ye Merry Gentlemen; Good King Wenceslas; The First Noel; O Christmas Tree=O Tannenbaum; Blue Christmas; Holly Jolly Christmas; Step into Christmas; Merry Xmas Everybody; Thank God It's Christmas; Christmas Lights; Little Saint Nick; Run Rudolph Run; Here Comes Santa Claus; I Saw Mommy Kissing Santa Claus; Baby It's Cold Outside; The Christmas Song=Chestnuts Roasting on an Open Fire; Do You Hear What I Hear; Mary's Boy Child; Mistletoe and Wine; Stop the Cavalry; Grandma Got Run Over by a Reindeer; You're a Mean One, Mr. Grinch; Walking in the Air; Lonely This Christmas; Christmas (Baby Please Come Home); O Little Town of Bethlehem; Angels We Have Heard on High; Ding Dong Merrily on High; In the Bleak Midwinter; We Three Kings; Once in Royal David's City; It Came Upon the Midnight Clear; Go Tell It on the Mountain; Up on the Housetop; Jolly Old Saint Nicholas; Bráðum koma blessuð jólin; Jólasveinar ganga um gólf; Göngum við í kringum
4: In Dulci Jubilo; Coventry Carol; Gaudete; Wassail; Here We Come a-Wassailing; Pat-a-pan; Mele Kalikimaka; Christmas Wrapping; 2000 Miles; Father Christmas; River; Christmas Time Is Here; Linus and Lucy; Must Be Santa; Nuttin' for Christmas; Wizards in Winter; Christmas Eve/Sarajevo`);
  Q('mu-mj', 'music', 'Name a Michael Jackson song (or a Jackson 5 one)', `
1: Thriller; Billie Jean; Beat It; Smooth Criminal; Bad
2: Black or White; Man in the Mirror; Heal the World; Earth Song; They Don't Care About Us; Rock with You; Don't Stop 'Til You Get Enough; Remember the Time; The Way You Make Me Feel; Dirty Diana; You Are Not Alone; Wanna Be Startin' Somethin'; Human Nature; Scream
3: Ben; Leave Me Alone; Jam; In the Closet; Will You Be There; Blood on the Dance Floor; You Rock My World; Liberian Girl; Another Part of Me; Speed Demon; P.Y.T.=PYT=Pretty Young Thing; Off the Wall; She's Out of My Life; Stranger in Moscow; Ghosts; Childhood; Gone Too Soon; Who Is It; Give In to Me; Dangerous; Smile; Rockin' Robin; I Just Can't Stop Loving You; Love Never Felt So Good; This Is It; ABC; I Want You Back; I'll Be There
4: Butterflies; Morphine; Xscape; Behind the Mask; Hollywood Tonight; Breaking News; Workin' Day and Night; Can't Let Her Get Away; Got to Be There; Cry; Unbreakable; Threatened; HIStory; Tabloid Junkie; Keep the Faith; Blame It on the Boogie; Can You Feel It; Shake Your Body; Never Can Say Goodbye; Dancing Machine; Ease on Down the Road
no: Moonwalk>That is his dance move, not a song!`);
  Q('mu-bts', 'music', 'Name a member of BTS', `
1: Jungkook=Jeon Jungkook; V=Taehyung=Kim Taehyung
2: Jimin=Park Jimin; Jin=Kim Seokjin=Seokjin; Suga=Min Yoongi=Yoongi=Agust D
3: RM=Kim Namjoon=Namjoon=Rap Monster; J-Hope=Jhope=Jung Hoseok=Hoseok
no: Lisa=Jennie=Rose=Jisoo>That is BLACKPINK!;Bang Si-hyuk>He made the group, but he is not in it!`);

  Q('mu-disney', 'music', 'Name a song from a Disney or Pixar movie', `
1: Let It Go; Hakuna Matata; Under the Sea; A Whole New World; You're Welcome; How Far I'll Go
2: Circle of Life; Be Our Guest; Beauty and the Beast=Tale as Old as Time; Colors of the Wind; Reflection; Part of Your World; Can You Feel the Love Tonight; I Just Can't Wait to Be King; Friend Like Me; Prince Ali; You've Got a Friend in Me; We Don't Talk About Bruno=Bruno; Surface Pressure; Into the Unknown; Show Yourself; Do You Want to Build a Snowman; For the First Time in Forever; Love Is an Open Door; I See the Light; When Will My Life Begin; Go the Distance=I Can Go the Distance; I'll Make a Man Out of You; Bare Necessities=The Bare Necessities; I Wan'na Be Like You; Remember Me; Un Poco Loco; Kiss the Girl; Poor Unfortunate Souls; Gaston; Belle; Supercalifragilisticexpialidocious; A Spoonful of Sugar; When You Wish Upon a Star; Bibbidi-Bobbidi-Boo; Heigh-Ho; Whistle While You Work; Beyond; Where You Are; Shiny
3: Mother Knows Best; Zero to Hero; Chim Chim Cher-ee; Someday My Prince Will Come; Something There; Almost There; Friends on the Other Side; Dig a Little Deeper; Strangers Like Me; Two Worlds; You'll Be in My Heart; Be Prepared; This Wish; Dos Oruguitas; The Family Madrigal; Waiting on a Miracle; What Else Can I Do; Know Who You Are; Fixer Upper; Lost in the Woods; Some Things Never Change; When I Am Older; Real Gone; Life Is a Highway; Trashin' the Camp; Son of Man; Just Around the Riverbend; I Won't Say=I Won't Say (I'm in Love); One Jump Ahead; Out There; God Help the Outcasts; Heaven's Light; Hellfire; Arabian Nights
4: Down in New Orleans; Ma Belle Evangeline; Honor to Us All; A Girl Worth Fighting For; Savages; Mine, Mine, Mine=Mine Mine Mine; The Mob Song; Les Poissons; Daughters of Triton; One Last Hope; Topsy Turvy; The Bells of Notre Dame; Everybody Wants to Be a Cat; Oo-De-Lally; The Siamese Cat Song; Bella Notte; Pink Elephants on Parade; Little April Shower; Cruella de Vil; Feed the Birds; Let's Go Fly a Kite; Step in Time; Can I Get a Chee Hoo; We're Back; What Could Be Better Than This; Get Lost; Welcome to Rosas; All of You
no: Golden=Soda Pop=Your Idol>That is KPop Demon Hunters (Netflix), not Disney!;Shrek=All Star=I'm a Believer>That is Shrek (DreamWorks)!`);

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

  // Answers are kept as plain text above; game.js turns them into lookup tables when a question is asked.
  window.UtlBank = { TOPICS, QS };
})();
