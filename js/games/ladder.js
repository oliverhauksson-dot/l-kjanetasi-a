/* Word Ladder. Loaded on demand by js/arcade.js: when the game is opened, and on the front page for the Daily Challenge box.
   Get from the top word to the bottom word by changing one letter at a time. Every step must be a real 4-letter word.
   The Daily Challenge is one ladder a day, the same for everyone on the same date (the player's own date, so a new
   ladder comes at their midnight). Opened from its card, it is practice: a new random ladder every game.
   Points: 1,000 for a ladder in par (the fewest steps possible), 100 less for each extra step, 150 less for each hint,
   plus a time bonus of up to 500 (2 less every second). A solved ladder is worth at least 100. Giving up scores nothing.
   One try a day: the first result of a day's ladder is saved on the device, and js/arcade.js won't open that day's ladder again.
   There is no leaderboard for Word Ladder (noBoard).

   The words come from SCOWL (lists of size 50 and below, no names), cross-checked with the MIT-licensed "word-list"
   package by Sindre Sorhus and the wordfreq word counts, so rare Scrabble words don't count. Rude words were taken out.
   SCOWL: Copyright 2000-2016 by Kevin Atkinson. Permission to use, copy, modify, distribute and sell these word lists,
   the associated scripts, the output created from the scripts, and its documentation for any purpose is hereby granted
   without fee, provided that the above copyright notice appears in all copies and that both that copyright notice and
   this permission notice appear in supporting documentation. Kevin Atkinson makes no representations about the
   suitability of this array for any purpose. It is provided "as is" without express or implied warranty. */
(() => {
  const { ctx, C, font, sfx, setScore, over, tween, pop, shake } = Arcade;

  // Words that count as a step, packed 4 letters at a time. EVERYDAY words are the ones puzzles, hints and shown answers
  // use. MORE are rarer words (and a few that are fine to type but not to show) that also count when typed.
  const EVERYDAY = 'ableacesacheacidacreactsaddsafaragaragedagesahemaideaidsaimsairsairyakinalasallyaloealsoaltoalumamenamidampsanewanteantiantsapesapexappsaquaarcharcsareaaresariaaridarmsarmyartsasksatomatopauntauraautoavidawayaxesaxisaxlebabebabybackbagsbailbaitbakebaldbaleballbalmbandbanebangbankbansbarbbardbarebarkbarnbarsbasebashbassbathbatsbaysbeadbeakbeambeanbearbeatbeaubeckbedsbeefbeenbeepbeerbeesbeetbegsbellbeltbendbentbergbestbetabetsbiasbidsbikebilebillbindbinsbirdbitebitsbledblewblobblocblogblotblowblueblurboarboatbodebodyboilboldboltbondbonebonybookboomboonboosbootborebornbossbothboutbowlbowsboysbragbranbraybredbrewbrigbrimbrowbuckbudsbuffbugsbulbbulkbullbumpbunkbunsbuoyburnburrburybushbustbusybuysbuzzbytecabscagecakecalfcallcalmcamecampcamscanecanscantcapecapscardcarecarpcarscartcasecashcastcatscavecellcentchapcharchatchefchewchicchinchipchitchopchowcitecitycladclamclanclapclawclayclipclotclubcluecoalcoatcodecoilcoincolacoldcoltcombcomeconeconscookcoolcoopcopecopscopycordcorecorkcorncostcosycoupcovecowscozycrabcramcrewcribcropcrowcruxcubecubscuescuffcupscurbcurecurlcurtcuspcutecutsdaftdaledampdamsdankdaredarkdarndartdashdatadatedawndaysdealdeandeardebtdeckdeeddeemdeepdeerdefydelidelldemodentdenydeskdialdicedietdigsdilldimedinedingdipsdiredirkdirtdiscdishdiskdivadivedockdoesdogsdoledolldomedonedonsdoordormdosedotsdovedowndrabdragdrawdrewdripdropdrumdualdubsduckductdudeduelduesduetduffdukedulldulydumpdunedungdunkduskdustdutydyeddyeseachearlearnearseaseeasteasyeatsechoeddyedgeedgyediteelseggsegoselseemitendsenvyepiceraseuroeveneverexamexitexpoeyedeyesfacefactfadefailfairfakefallfamefangfansfarefarmfastfatefawnfearfeatfeedfeelfeesfeetfellfeltfendfernfestfeudfiatfifefigsfilefillfilmfindfinefinsfirefirmfishfistfitsfiveflagflakflapflatflawflaxfleafledfleeflewflexflipflopflowfluxfoamfoesfoilfoldfolkfondfontfoodfoolfootfordforeforkformfortfoulfourfowlfoxyfratfrayfreefretfrogfromfuelfullfundfunkfursfuryfusefussfuzzgagsgaingaitgalagalegallgameganggapsgarbgaspgategavegazegeargemsgenegentgermgetsgiftgigsgillgiltgirlgistgivegladgleeglenglowgluegoalgoatgoesgoldgolfgonegonggoodgoutgowngrabgradgramgraygrewgreygridgrimgringripgritgrowgrubgulfgullgumsgurugustguysgymshackhailhairhalehalfhallhalohalthandhanghankhardhareharmharpharthashhatshaulhavehawkhayshazehazyheadhealheaphearheatheckheedheelheirheldhelmhelphemphensherbherdhereherohidehighhikehillhindhinthipshirehisshitshivehoaxhogsholdholeholyhomehonehoodhoofhookhoophopehopshornhosehosthourhowlhubshueshuffhugehugshulahulkhullhumphunghunkhunthurthushhutshymnhypeicediconideaidleidolinchinfoinksinnsintoirisironisleitchitemjackjadejamsjarsjawsjaysjazzjeepjestjetsjinxjivejobsjoinjokejoltjoysjudojumpjunkjuryjustkalekeelkeenkeepkeptkeyskhankickkidskilnkilokindkingkisskitekitskiwikneeknewknitknotknowlacelacklacyladylagslaidlairlakelamalamblamplandlanelapslarklashlastlatelavalawnlawslayslazyleadleafleakleanleapleesleftlegslendlenslentlessletslevylicklidsliedlieslieulifeliftlikelilylimblimelimolimplinelinklionlipslisplistliveloadloafloanlobelocklocoloftlogologslonelonglookloomlooplootlordloreloselosslostlotsloudlovelowslucklulllumplunglurelurklushlynxmacemademaidmailmainmakemalemallmaltmamamanemansmanymapsmaremarkmarsmartmashmaskmassmastmatemathmatsmayomazemeadmealmeanmeatmeekmeetmeltmemememomendmenumeremesameshmessmicemildmilemilkmillmimemindmineminiminkmintmissmistmitemittmoanmoatmobsmockmodemoldmolemonomoodmoonmoormootmoremornmossmostmothmovemuchmuckmugsmulemumsmusemuskmustmythnailnamenapsnavenavynearneatneckneedneonnestnetsnewsnewtnextnicenickninenodenodsnonenooknoonnopenormnosenotenounnovanullnumbnutsoaksoarsoathoatsobeyoddsodoroffsogreoilsoilyokayomenomitonceonesonlyontoopalopenopusoralorcsoutsovalovenoverowedowesowlsownspacepackpactpadspagepaidpainpairpalepalmpalspanepangpanspantpapaparkpartpasspastpathpatspavepawspayspeakpearpeaspeatpeckpeekpeelpeeppeerpensperkpermpesopestpetspickpiedpierpiespigspikepilepillpinepingpinkpinspintpipepitapitspityplanplaypleaplotplowployplugplumpluspodspoempoetpokepolepollpolopondponypoolpoorpopsporeporkportposeposhpostpotspourpraypreppreyprodprofprompropprospubspuckpuffpullpulppumapumppunkpunspuntpupspurepushputsputtquadquayquidquitquizracerackraftrageragsraidrailrainrakerampramsrangrankrantrapsrarerashrateratsraveraysreadrealreaprearredsreedreefreelreinrelyrentrestrhearibsricerichrickrideriferiffriftrigsrimsringrinkriperipsriseriskriteroadroamroarroberockroderodsrolerollroofrookroomrootroperoserosyroutrowsrubsrubyruffrugsruinrulerumprunerungrunsruserushrustsacksafesagasagesaidsailsakesalesaltsamesandsanesangsanksarisashsavesaysscamscanscarsealseamseasseatseedseekseemseenseerseesselfsellsemisendsentsetssewnshamshedshinshipshoeshopshotshowshunshutsicksidesiftsighsignsilksillsilosinesingsinksiresitesitssizeskewskidskimskinskipskisskitslabslamslapsledslewslidslimslipslitslotslowslugslumslursmogsmugsnagsnapsnowsnugsoaksoapsoarsobssocksodasofasoftsoilsoldsolesolosomesongsonssoonsootsoresortsoulsoupsourspamspansparspatspecspedspinspitspotspunspurstagstarstaystemstepstewstirstopstowstubstudstunsuchsuedsuessuitsumosumssungsunksunssuresurfswagswamswanswapswatswayswimsynctabstacktacotacttagstailtaketaletalktalltametangtanktapetapstarttasktaxitealteamtearteasteenteestelltemptendtenstenttermtesttextthanthatthawthemthentheythinthisthusticktidetidytiedtiertiestifftiletilltilttimetingtinstinttinytipstiretoadtoestofutoiltoldtolltometomstonetongtonstonytooktooltoottopstoretorntosstotetotstourtouttowntoystramtraptraytreetrektrimtriotriptrottroytruetubetubstucktunatuneturfturntututwigtwintypetypotyreundounituponurgeuseduserusesvainvalevanevansvaryvasevastvealveerveilveinventverbveryvestvetovialvibeviceviewvilevinevisavivavoidvoltvotevowswadewagewaitwakewalkwallwandwantwardwarewarmwarnwarpwarswarywashwaspwattwavewavywaysweakwearwebsweekweepweirweldwellwentweptwerewestwhatwhenwheywhimwhipwhomwickwidewifewigswikiwildwillwiltwindwinewingwinkwinswipewirewisewishwithwitswokewolfwontwoodwoofwoolwordworeworkwormwornwrapwrenyankyardyarnyawnyeahyearyellyelpyetiyogayogiyokeyolkyourzealzerozestzetazinczonezoomzoos';
  const MORE = 'abedabetablyabutacedachyacmeacneaeonagogahoyailsajaralesalgaalmsammoamokankhanonapsearksartyashyaverawedawryaxedaxonayesbaasbadebalkbanibarfbaskbastbatebaudbawlbermbevybibsbidebierbilkblabblahblipboasbobsbogsbolabolebollbombbongboorbopsboshbozobradbrasbratbumsbungbuntburgburpbussbutsbyescaskcedechugchumclefclodclogclopcoaxcobscodacodscoedcogscoifcokecolscomacooscootcotecotscowlcragcrawcrudcuedcullcultcurdcusscystczardabsdadodadsdaisdamedaubdazedeaddeafdebsdeftdensdewydieddiesdikedimsdintdocsdododoerdoffdoltdoomdopedorydotedothdourdozedramdraydrugdudsdumbdunsduosdupedyereaveebbsekedelksellselmsemiremuseonsergoerrsespyetchevesevilewesexecexesfadsfainfartfatsfaunfazefedsfensfetafibsfieffinkfirsfizzflabflanflayflitfloeflogflubfluefoalfobsfogsfumegaffgalsgapegashgawkgaysgeekgeesgeldgelsgildginsgirdglibglobglumglutgnatgnawgoadgobsgodsgoofgoongoopgoregorygoshgrogguffgulpgunkgunsgushgutsgyrohafthagshakehamsharkhatehathhawshefthemshershickhilthobohockhonkhoothovehowshuedhumshurlhuskhypoibexibisicesickyidesidlyiffyillsimamimpsinkyionsiotairksismsjabsjagsjailjambjeerjeezjelljerkjibejigsjinnjockjogsjohnjoshjowljugsjutejutskegskelpkenskerbkillkiltkinkkithkooklabsladeladslainlamelardlasslathlatslaudlazeleasleekleerleislestliarlicelieflienliltlintliralireliteloamlobslocilodelogeloinlollloonlopelornloutluaulubelugslutelyremadsmaimmattmaulmegsmeldmeowmetemewsmicamienmikemilsminxmiremodsmollmoltmomsmonkmoosmopemopsmotemowsmullmurkmushmussmutemuttnabsnagsnapenarcnarynaysnerdnibsnighnitsnoelnoesnoshnosynousnukenunsobitoboeodesogleohmsoinkokraonusonyxoopsoozeoptsorbsoresouchoursoustovumoxenpailpallpapspareparspatepealpecspeedpeespegspeltpentpeonpertpewspicapipspithplodploppockpolspompponepoohpopeposypoutpramprimprowpsstpugspukepunypupapurlpurrpusspyrequipracyragaraptrasprazerazzreamredoreekrefsrendrepsrevsrilerimerindriotroanrobsromproodroterotsroveruberuderuesrumsruntruskrutssacssagosagssakisanssapssasssatesawsscabscadscudscumsearsecssectseepsereserfsewsshadshahshesshimshodshoosiltsimssinssipssirsslatslawslayslobsloeslogslopsnipsnobsnotsnubsodssolssopssownsowsspasspayspewspryspudstabsubssudssuetsulksumpswabswigswumtalctamptamstanstaretarotarptarstatstautteakteatteedteemterntheethouthruthudthugticstinetoedtogatogstoketombtorstorttowstrigtrodtsartubatufttugstushtusktweetwittwostyketyrouglyulnaumpsuntoureauricurnsvampvatsveepveldvendvetsviedviesviolvisevolewackwadiwadswaftwagswaifwailwalewanewartwaxywealweanwedsweedweftweltwendwetswhamwhetwhewwhirwhitwhizwhoawhyswilewilywimpwinowirywispwoeswombwooswovewowswritwussyaksyamsyawlyeasyipsyoreyousyuckyulezanyzapszingzipszitspawncarbkartdiffdorkbotsmegachaicamostatmetagothbriepongfauxdangcompparatechphewgeezvlogorca';
  // The start and goal words of practice ladders: everyday words that most people (and kids) know, picked by hand.
  const ANSWERS = 'acid arch area arms army aunt baby back bake ball band bank barn bath beam bean bear beat beef bell belt bend bike bird bite blue boat body bold bolt bone book boom boot boss bowl bulb bull burn bush busy buzz cage cake calf calm camp cape card care cart case cash cast cave cell chat chef chin chip city clay clip club clue coal coat code coin cold colt cook cool copy cord core corn cost crab crew crop crow cube cure cute dark dart dash date dawn deal dear deck deep deer desk dice dirt dish dive dock doll door dove down drag draw drip drop drum duck dune dust duty earn ease east easy echo edge exam face fact fair fall fame farm fast fear feed feel fern file fill film find fine fire firm fish fist five flag flat flip flow foam fold folk food fool foot fork form fort four free frog fuel full gain game gate gear gift girl glad glow glue goal goat gold golf good grab gram gray grin grip grow hail hair half hall hand hang hard hare harp hawk head heal hear heat help herb hero hide high hike hill hint hive hold hole home hood hook hoop hope horn host hour huge hunt idea inch iron item jazz jump keen keep kick kind king kite knee knit knot lake lamb lamp land lane last late lawn lazy lead leaf lean leap left lens life lift lime line link lion list live load loaf loan lock long look loop lord lose loud love luck lung mail main make male mall mark mask mast mate math maze meal mean meat meet melt menu mice mild mile milk mill mind mine mint mist mole mood moon moss moth move nail name navy near neat neck need nest news next nice nine noon nose note oven pace pack page pain pair pale palm park part pass past path peak pear pick pile pine pink pipe plan play plot plug plum poem poet pole pond pony pool poor port pose post pour pull pump pure push race raft rail rain rake rank rare rate read real rent rest rice rich ride ring ripe rise road roar rock role roll roof room root rope rose ruby rule rush rust safe sail salt same sand save seal seat seed sell send shed ship shoe shop shot show side sign silk sing sink site size skin skip slim slip slow snap snow soap sock soda sofa soft soil sole solo song soon sort soul soup spin spot star stay stem step stew stir stop suit sure swan swim tail take tale talk tall tame tank tape task taxi team tell tent test text thin tide tile time tiny tire toad told tone tool tour town tree trip true tube tune turn twin type unit vase vast vest view vine vote wait wake walk wall want warm wash wave wear week well west wide wild wind wine wing wise wish wolf wood wool word work worm wrap yard yarn year yoga zero zone'.split(' ');
  // The Daily Challenge: one ladder a day from 1 December 2026, 8 letters each (start word, then goal word), 1,001 days
  // (a whole number of weeks, so after that it starts again on the same weekday). Each one was checked ahead of time:
  // its shortest way uses only everyday words, and no rarer word makes it shorter. Par goes up through the week:
  // 3 steps on Monday and Tuesday, 4 on Wednesday and Thursday, 5 on Friday and Saturday, 6 on Sunday.
  const DAILY = 'homedunehangmatehostseatlinedecktankwisefillsoupmildpolebeanloadwakeniceholdwavelandbushwishrakemoonhandgoodsoleeaseballkindfirmleftfindgirlroletamegiftzonebusysinksolofearwestwishnicewildmenuhiveraftrustdeerpinesoapyardheromilesavepoleheadseedfallpullharpmeetsandfairvineluckranksilkfullsavemildmeandeckwoodcamplinehoodkingearnriperustcureworkhillsitericecurerootheallivebabyridepoemeastcapehidelakecoltloanroarfirmteambankfoamwisebluesnapharesidehandherotapebellfindpoolbeammallteamhailfarmdearnoonlockrisewashsideharpcoltseatfullbearfisthallneckraftpartcapepilecavevinedartdicewildlimepulltourwoodbookfinelatemolefineformtailfamehorntunecutecostmainmicehostringpostmolemeetfistsoftposeposefootpagehornbeamsouppacenooncoredartlovewordcagefivemindcardpassboldfillmarkwormshoebonelungpacetaskhomepalmbeltwindfileeastmilefoamfamesofapackmakepostmintworkbanktinyhikewarmtoadrootneardragloafhairsoilhilldeallosemarklookshoecordbeatsoftneatsockcitylifezonetidetalkshedfuelhideyardpoetmatemathpoetleapwarmkindmilkcavelandhealballrocklakestewbearsailgoldrealgatefeedfallminedirtmealfastburnratefuelhelpfilmcoldhairgiftliferichhardwakesoulchinhanglinkducktellpoorfilecardshothoodwolffourcoolcoinmailtellpoortallroomtentbodygoodtaskbendwingforkloselookmeathailfootcalmmindfoolhopetalkneeddunedeskharetilebeanspotbikeringsongrockleadfiretunemeanrailbellsoonboatdiveyarnbirdwallshotcordstopcheffooldateburnboomfeedwestsnowcropporthuntsongforkclaypluglazydeskcaretoneminemastdearnewsbodyfortwoolslowyeardockdiveleadlastpackmakepathcubemalehourspintilerainpurebootnearlinksortfoodshowstemsurecitytidewellcalmmathridebossvestsuremastcakebootfoldnextdustkeeptentlanenailbirdcutewolfponyleaplordlamblivebitelensitemshedvasehuntboatshipbushsizeeasecampnailsoulrushmalerealhardeasytanktextkeendealripefacedarkrichneckboomcoldrolenamehalfpinkbulbpipeheatcakefarmfoodhalfmazeracesandwellpipefreeshowpinebulblordeasybitecubewingpilerarefolkbabypalmmisttakeholepoemvestslimkeenthinsendwantheatpicknavybakebathwordbeltswimnotepeaksamehiveshiptwinmeltfishlampfiveherbportpastsofapeakwashmilkgoldsortfireroadboltpartsafefeelnineweekpastfoldhawkbolttoadbullfilmsizetaletamedollcoattalllimecopygrowroomcoreracecasewantglowsoontoldcodesoilsalttirevastleafflagsinkbackrisegatewormpondlastdirtdustsellnametoldcodetexthearfeelbarnbikesolopureplumsuitlanecoinmenusingdeerplumheadholepondtinycashgoatcagemallroofcrowformchinricefolkplotclaybowltailnavyearntakevasttalerushmasktimesolepearbarnbendbullsealluckmisthikelampsockropefactnineskipbooknotetirerosepaletypewalkswanhearbeatpoolclipstarfishyarnmazefactsitepinkdishpassroarflatmeatcasehallcostcellfourmossgoatsealdollcastfearsilkduckshopleftbackmoonpaleslimcarecookmosscastfairwoolmoveherbleafboldflatcoalsnapmailyearbeefbosslensroadstirtimecartreadhourparkdoveneedmainranklunghopesamerosepageareagrindockcropropehoopcrowsuitbathpushsafebandmaskrakestarskinmintrollcartzerothinmovefortcoolslowseedflipchatkeepcelldawncashloadnextsingtoolleanbeefwallmeltdarkwinelaterulekingrestwindgameneatkitebusytestlistdashplottoolwidelovewinesailtownhookdoorsellcopydovemoodspotwalkrollchatholddicefastgoalchiptypelistchipcoatweekpickswanpeardripgrayhawklongbakecookflowrentflagglowdropgrinstewsendwavedawnbonetestreadparkcalfnestflipshoptonegamemothfacepainskiprarerentnosemillrainhintratemothnestgearrestfreecornnosegainslipcornmillwearsaltleanloudgraycrewplaygrowdatecalfkickwearswimgramkneesteppushrulesoaplocknewspathlongvaserailmicetourslipgrabpairpaingripgladclipgaingrabwidetapegramareabowlroofskinstembandwaitpumplambplaytripbluepourzeromealmoodhintplangripstepsnowdragcrewloanhelpgladdripauntkickturnlawntwindeepcoalhoopitemstophookliftloopgoalgirlpumpdoorgolfpourgolfloopliftdeepgeartreeglueauntwaitdropchefpilefaststirplugdownturnslowknotponytubeknotflowdesksitewideturntownkitedashcostdirtvineacidtripvotetubemallhornmaskraftfactreadsoletoadpostrisehugerubyplancrablakebeltbeatmatelazycalmhillharetailwalkfirmfeelchipstepmooddivevastyarnhikecoolneardeeprulenosetalkbikefuelmilkmildcastmossbabycookpairwindcardbendboatrakelockbankfeedvotewingsoilfolkfivehearmalerailgiftridelovefoamswimmeattaskpipepackwisetaleflatbirdcarecasevestpasthealcoreloopearncodecampposeflagmoonskinfliptextrustdusteasykeenbellbeamcoldrosecalfsocknaildragbeanholdcoatwakerankdollfoodmintformleapbootcoalbackfillsolobulbtallmothdishrichmindpartlazydatelordhelpsailsandminetoldcellcapetuberainsoulneedmolemailparkfoolsavesaltrolehailfulllivenotefamepolericeeastyardringfarmdealbonelifeballsafegripwantcutewarmsenddicewoodmarklastherochinsliplandbarncubetametonetesthoodpagetimemastbandsoapnestbeefliftsortwormtunerentbusywellmistboltswancoinstarpooltourhalfhiveworkroomhidetelltownropelongleftsizepushnextyearfilmfortsnapteamtypelanesofagoodpalmauntlinkdawnportpalebullfilepinemovesoftflowfistbookhalllinewinepaindartlawnripepickdeckmeetsinkmazetapehostfairtilehangsealpullwoolcordhomeloudlensmenuroadgoldtidesellgramnamepoetlimemillmicelatebearluckfootstophandnicehintcashgearkingsurecartgametirecityninemathfishforkmeancakedockhopemealstemsnowloudcornlistpoemheadnewsdeerslimfiremeltheatcurebosssoonpinkdunesoupplugwallgolfloseduckpourfoldspothardsamesingsidetinyfreefearneckleangoalwearcrewhooktanksuitshowrootsilkrockrushrollwildkickcoltharprestweekkeepchatcrowshoeholefallpondtentpassfacenoonbakemakehairleadskipshotcropmilegirlcopybowlsheddeartreeneatwishgateseeddovestewshopdripgainbluehourdownrarevasehawkwordbitekneeplotbathdishzonecagefineboldkitepurerealspingrabseattwingoatacidgrinwestpeakboomglowlookracegraywaitfindherbshipsonghuntkindbushpathdashratenavytakeburntoolclaywrappumploadareaacidgladcrabgrowchefloafpearhoopfourpacelungdutypoorplanclipwavedarkcrabplayroarspincavezerodoorwolfeasemainjumplambbacksandponyvotebacktaildroproofdealminedownbodycitysizemileballmolelastposetextpinedawnwooddirtpairleafmailbowllakelongfoodleftpoetlookhelploudwildwoolplumstirsameballtallsamepackwingmazecityeaseturnloverankruleshotmeantellsoapslimballfarmcutesoletoldneatlasttypepooleasefilewindbonepacebellflatsandholdfullcapetoldsidehourwallholdforkwestnewssilkrulesoapreadmasthairlungbikelanefeargatelinecityratesonghardpacepearcoatwavezerosizeheatlambslowflatmintwidecalftoolcagemindlampwormfeedcashboneslimringruleboldmovebikehalfbeltrankdusthomemistfuelmainstewheadzeromoonmealtamebosscartdownsingcodesealpassstoppartteamswanworkcuredeeplensgoodhelpbirdboattideyarnplumroadsamepalmwakefacttimeposewisemovericesonghivedeskmailkeepmatepinepolecagehostpeaktailfoodmeatkingdunewormluckshowcalfbullwakefarmbonepackloudfirefalleasynestsuitdealflowyardwinddashcapeeastgamesandfeeltellroomlaneheatdutyjumpbeambootpackvastkingbonenineduckmilepainkneestopfastsodahoodrolehalfwellsendsizedeckrichlimecostwestfoldcostjumpdollpalecornpolepoormeatmistneatbowlwashluckmoodleaphallcoltfastboltnoonpiperarerushmolelastcalfpoolgiftnailroomwestpeakhopesamebakehawkrubyripeshotnestbulbdeskjumptolddatecorefarmcasefortwineroadholefeelworkmalllosestirduckmeatfistbandmakecashgatebosscartfilllordwishsongwoolhivemazecardflipshopsoftwoodbarnfirmfarmhopefirmheadlongheroyearbeltlovecordtakefilmlastmovefoamboltmeltpickdeareaseroserichhandyarnbitenewsmallhostmossfeeltestshedauntrichformharelinewildcaseraftsurewishyardfinekingsaltnicenoonpalmholelambtimebusyvasefirebellbulblakefourtallgrinhillhardworksellheadsolenavyfacttallmeanhookturnlivecalmneartalkcakepoetpurerockvinemalldovewantshedsurehangdirtbossmovelaneboomrockzeroneedroarhookwormdashduckfirerootgatehandlakefindhardhandmastwineearnhikefoamteampathdesksnapmillfinepackrateponytimerocksaverocklandlivefeelloaffamehailtalkfullcalfbeandollvotelongbitearmstallskiphoopstempagebankhorntonemakesortmeltfactnestherbrainbulbtoldstirmindmealdirtcardcellfooltalltenttailcropleftwakecookgrinbendgearfacedartfoolpairtankpolelawnboomloafpondliftdeerdarkcastfinddicechiplooksealfistwashcutelungmarkdateloanhillbulbfortwoodsamepastfallcaresamelensbootkickcoinsafesingmilkrestportcointireridemistsorthangcosttilepoorpinktidemillshopflipfearkeeploaddoveropenestvastcubeleanracetankpace';
  const FIRST_DAY = Date.UTC(2026, 11, 1);

  /* ---------- Words and ladders ---------- */
  let dict = null, every = null, groups = null;
  function loadWords() {
    if (dict) return;
    dict = new Set(); every = new Set(); groups = new Map();
    const add = (packed, ev) => { for (let i = 0; i < packed.length; i += 4) { const w = packed.slice(i, i + 4); dict.add(w); if (ev) every.add(w); } };
    add(EVERYDAY, true); add(MORE, false);
    // Words that differ in just one spot share a group: cold and cord are both in "co_d".
    for (const w of dict) for (let i = 0; i < 4; i++) {
      const k = w.slice(0, i) + '_' + w.slice(i + 1);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(w);
    }
  }
  const isWord = (w) => { loadWords(); return dict.has(w); };
  const diff = (a, b) => { let n = 0; for (let i = 0; i < 4; i++) if (a[i] !== b[i]) n++; return n; };
  function neighbours(w, only) {
    const out = [];
    for (let i = 0; i < 4; i++) for (const v of groups.get(w.slice(0, i) + '_' + w.slice(i + 1)) || []) if (v !== w && (!only || only.has(v))) out.push(v);
    return out;
  }
  // The shortest ladder from a to b, as a list of words from a to b, or null. only: a set of words to stay within.
  function shortest(a, b, only) {
    loadWords();
    const prev = new Map([[a, '']]), q = [a];
    for (let h = 0; h < q.length && !prev.has(b); h++) for (const v of neighbours(q[h], only)) if (!prev.has(v)) { prev.set(v, q[h]); q.push(v); }
    if (!prev.has(b)) return null;
    const path = [];
    for (let w = b; w; w = prev.get(w)) path.unshift(w);
    return path;
  }
  // The way to show a ladder: everyday words if they can do it, any words if not.
  const bestWay = (a, b) => { const p = shortest(a, b, every); const q = shortest(a, b); return p && q && p.length === q.length ? p : q; };

  const dayNumber = (day) => Math.round((Date.parse(day + 'T00:00:00Z') - FIRST_DAY) / 864e5);
  function dailyPuzzle(day) {
    const n = DAILY.length / 8, i = ((dayNumber(day) % n) + n) % n;
    const start = DAILY.slice(i * 8, i * 8 + 4), target = DAILY.slice(i * 8 + 4, i * 8 + 8);
    return { start, target, par: shortest(start, target).length - 1 };
  }
  function practicePuzzle() {
    loadWords();
    const pick = () => ANSWERS[Math.floor(Math.random() * ANSWERS.length)];
    for (let tries = 0; tries < 500; tries++) {
      const start = pick(), target = pick();
      if (diff(start, target) < 3) continue;
      const p = shortest(start, target, every), q = shortest(start, target);
      if (!p || p.length !== q.length || p.length < 4 || p.length > 6) continue; // 3 to 5 steps, all doable with everyday words.
      return { start, target, par: p.length - 1 };
    }
    return dailyPuzzle(Arcade.today());
  }

  /* ---------- Each day's first result, saved on this device ---------- */
  const KEY = 'arcade:ladder-days';
  function results() { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } }
  // Saves a day's result unless that day already has one. Keeps the last 60 days. Returns true if it was the first.
  function keepResult(day, r) {
    const all = results();
    if (all[day]) return false;
    all[day] = r;
    const out = {};
    Object.keys(all).sort().slice(-60).forEach((d) => { out[d] = all[d]; });
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch (e) {}
    return true;
  }

  /* ---------- The game ---------- */
  const TILE = 42, GAP = 6, PITCH = 48, SLOTS = 5; // SLOTS: rows between the start and the goal.
  const GREEN = '#3f9a5c', GOLD = '#d1a33a', EDGE = '#3a3052', DARK = '#120e1c';
  const KEYS = ['QWERTYUIOP', 'ASDFGHJKL', '>ZXCVBNM<']; // > is Enter, < is Backspace.
  const KG = 5;
  // Where everything is. The ladder: its left side GX, its middle BX, TOP and the goal at GOAL_Y. The keyboard: the size of a key
  // KW, KH (BIG: Enter and Delete), its middle KX and its top KY. INFO: the line with par and time, MY: messages.
  let W, H, GX, BX, TOP, GOAL_Y, KW, KH, BIG, KX, KY, INFO, MY, BTN;
  function place(r) {
    W = 400; H = 620; BX = KX = W / 2; TOP = 66; KW = 34; KH = 50; BIG = 52; KY = 440; INFO = 52; MY = 418;
    BTN = { undo: { x: 8, y: 6, w: 92, h: 36, t: 'UNDO' }, hint: { x: 108, y: 6, w: 92, h: 36, t: 'HINT' }, quit: { x: 292, y: 6, w: 100, h: 36, t: 'GIVE UP' } };
    if (r) { // A phone held sideways, r times as wide as it is high: the ladder on the left, all the rest to the right of it.
      H = 372; W = Math.round(H * r);
      const board = 316, keys = Math.min(545, W - 34 - board), m = (W - board - keys) / 3, x = W - m - keys; // board: with its words at both sides
      KW = (keys - 9 * KG) / 10; KH = 56; BIG = Math.max(44, KW * 1.5); KY = H - 14 - 3 * KH - 12;
      BX = m + board / 2 - 4; KX = x + keys / 2; TOP = (H - (SLOTS + 1) * PITCH - TILE) / 2; INFO = 80; MY = 142;
      const w = (keys - 16) / 3;
      BTN.undo.x = x; BTN.hint.x = x + w + 8; BTN.quit.x = x + 2 * w + 16;
      for (const b of Object.values(BTN)) { b.y = 14; b.w = w; b.h = 44; }
    }
    GX = BX - (4 * TILE + 3 * GAP) / 2; GOAL_Y = TOP + (SLOTS + 1) * PITCH;
  }
  place(0);
  const STEP_COST = 100, HINT_COST = 150, TIME_BONUS = 500, TIME_DROP = 2;
  const up = (w) => w.toUpperCase();
  const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const plural = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');

  const ladder = {
    W, H, color: 'var(--lime)', title: 'Word Ladder', label: 'Points', typing: true, quietScore: true, noBoard: true,
    hint: 'Type a word and press <kbd>Enter</kbd>, or tap the letters. <kbd>Space</kbd> for a hint, <kbd>Backspace</kbd> on an empty row to undo. <kbd>Esc</kbd> to leave',
    // For the Daily Challenge box, and the past days on games/ladder.html (js/ladder-days.js).
    daily: dailyPuzzle,
    answer: (day) => { const p = dailyPuzzle(day); return bestWay(p.start, p.target); }, // One shortest way, as a list of words.
    result: (day) => results()[day] || null,
    wide(r) { place(r); this.W = W; this.H = H; this.rects = null; },
    reset() {
      loadWords();
      this.day = Arcade.daily ? Arcade.daily() : null;
      const p = this.day ? dailyPuzzle(this.day) : practicePuzzle();
      this.start = p.start; this.target = p.target; this.par = p.par;
      this.first = this.day ? results()[this.day] || null : null; // Today's ladder was already played on this device.
      this.steps = []; this.input = ''; this.hints = 0; this.t = 0; this.done = false; this.solved = false; this.reveal = null;
      this.quitArmed = 0; this.hintAt = -9; this.later = null; this.ptr = null; this.pressed = null; this.burst = []; this.last = null;
      this.msg = ''; this.msgA = { a: 0, s: 1 }; this.shakeRow = { dx: 0 }; this.goalHop = [0, 1, 2, 3].map(() => ({ y: 0 }));
      this.flash = { a: 0 }; this.show = { a: 0 }; tween(this.show, { a: 1 }, 350, { ease: 'out' });
      setScore(0);
      if (this.first) this.say('Replay for fun: today\'s result is saved', 2400);
      else this.say(up(this.start) + ' to ' + up(this.target) + ' in ' + plural(this.par, 'step'), 2000);
    },
    top() { return this.steps.length ? this.steps[this.steps.length - 1].w : this.start; },
    next() { const way = bestWay(this.top(), this.target); return way && way.length > 1 ? way[1] : ''; }, // The next word on the shortest way, for Jurtu's practice round (js/practice.js).
    say(text, ms = 1400) {
      this.msg = text; this.msgA = { a: 1, s: 0.4 };
      tween(this.msgA, { s: 1 }, 420, { ease: 'back' });
      tween(this.msgA, { a: 0 }, 400, { delay: ms, ease: 'in' });
    },
    wobble(text) { sfx.hit(); this.shakeRow = { dx: 1 }; tween(this.shakeRow, { dx: 0 }, 420, { ease: 'out' }); if (text) this.say(text); },
    type(ch, held) {
      if (this.done) return;
      if (ch === '<') {
        if (this.input.length) { this.input = this.input.slice(0, -1); sfx.tone(300, 0.03, 'square', 0.02); } else if (!held) this.undo(); // Backspace held down only clears the letters.
        return;
      }
      if (ch === '>') { this.enter(); return; }
      if (this.input.length >= 4) return;
      this.input += ch.toLowerCase();
      sfx.tone(520, 0.03, 'square', 0.02);
    },
    enter() {
      const w = this.input, from = this.top();
      if (w.length < 4) { this.wobble('Type a 4-letter word'); return; }
      if (w === from) { this.wobble('Change one letter'); return; }
      if (diff(w, from) > 1) { this.wobble('Change just one letter'); return; }
      if (!isWord(w)) { this.wobble('Not in the word list'); return; }
      if (w === this.start || this.steps.some((s) => s.w === w)) { this.wobble('Already on your ladder'); return; }
      this.addStep(w, false);
    },
    addStep(w, hinted) {
      const s = { w, hinted, from: this.top(), s: { k: 1.25 } };
      tween(s.s, { k: 1 }, 260, { ease: 'back' });
      this.steps.push(s); this.input = '';
      if (w === this.target) { this.win(); return; }
      const left = diff(w, this.target);
      sfx.tone(440 + (4 - left) * 110, 0.07, 'triangle', 0.05);
    },
    undo() {
      if (this.done || !this.steps.length) return;
      const s = this.steps.pop(); this.input = '';
      sfx.tone(260, 0.06, 'triangle', 0.04);
      this.say('Took back ' + up(s.w), 900);
    },
    useHint() {
      if (this.done) return;
      const way = bestWay(this.top(), this.target);
      if (!way || way.length < 2) return;
      this.hints++;
      pop(BTN.hint.x + BTN.hint.w / 2, BTN.hint.y + BTN.hint.h + 14, '-' + HINT_COST, C.pink, 11);
      sfx.tone(660, 0.05, 'triangle', 0.05); sfx.tone(880, 0.08, 'triangle', 0.05);
      // The best way goes through a word that is on the ladder already: back to that one, instead of having it twice.
      const at = way[1] === this.start ? 0 : this.steps.findIndex((s) => s.w === way[1]) + 1;
      if (at || way[1] === this.start) { this.steps.length = at; this.input = ''; this.say('Hint: back to ' + up(way[1]), 1400); return; }
      this.say('Hint: ' + up(way[1]), 1100);
      this.addStep(way[1], true);
    },
    giveUp() {
      if (this.done) return;
      if (this.t - this.quitArmed > 3 || !this.quitArmed) { this.quitArmed = Math.max(this.t, 0.001); this.say('Tap GIVE UP again to see the answer', 2200); return; }
      if (this.t - this.quitArmed < 0.6) return; // A double tap is not an answer to that question.
      this.done = true;
      this.reveal = bestWay(this.start, this.target);
      shake(5, 300); sfx.lose();
      const firstToday = this.day && keepResult(this.day, { ok: false, s: 0, n: 0, p: this.par, h: this.hints, t: Math.floor(this.t) });
      this.last = null;
      const line = 'The ladder was ' + this.reveal.map(up).join(' › ') + '.'
        + (this.day ? firstToday ? ' A new ladder comes at midnight.' : ' Your first result today still stands.' : '');
      this.later = { t: 2.4, fn: () => over(null, line) };
    },
    win() {
      this.done = true; this.solved = true;
      const n = this.steps.length, secs = Math.floor(this.t);
      const time = Math.max(0, TIME_BONUS - TIME_DROP * secs);
      const pts = Math.max(100, 1000 - STEP_COST * Math.max(0, n - this.par) - HINT_COST * this.hints + time);
      setScore(pts);
      const perfect = n === this.par && !this.hints;
      this.last = { start: this.start, target: this.target, n, par: this.par, pts, day: this.day };
      let note = '';
      if (this.day) {
        const firstToday = keepResult(this.day, { ok: true, s: pts, n, p: this.par, h: this.hints, t: secs });
        if (firstToday) Arcade.stat('ladderday', this.day); // For the ladder streak badges (js/progress.js).
        note = firstToday ? ' Saved as today\'s result. A new ladder comes at midnight.'
          : this.first && this.first.ok ? ' Your first result today stands: ' + this.first.s.toLocaleString('en') + ' points.' : ' Your first result today still stands.';
      }
      const line = up(this.start) + ' to ' + up(this.target) + ' in ' + plural(n, 'step') + ' (par ' + this.par + ')'
        + (this.hints ? ', ' + plural(this.hints, 'hint') : '') + ', ' + clock(secs) + '. ' + pts.toLocaleString('en') + ' points.' + note;
      // The goal word jumps letter by letter and confetti flies.
      this.goalHop.forEach((h, i) => tween(h, { y: -22 }, 200, { delay: i * 80, ease: 'out', yoyo: true }));
      this.flash = { a: perfect ? 0.5 : 0.25 }; tween(this.flash, { a: 0 }, perfect ? 800 : 500, { ease: 'out' });
      this.confetti(GOAL_Y + TILE / 2, perfect);
      if (perfect) shake(4, 260);
      this.say(perfect ? 'PERFECT LADDER!' : n === this.par ? 'IN PAR!' : 'SOLVED!', 1400);
      sfx.win();
      this.later = { t: 1.7, fn: () => over(pts, line, perfect ? 'Perfect ladder!' : 'Solved!') };
    },
    // Leaving while the solved ladder (or the answer) is still shown: the result counts, also for the streak and the daily days.
    finishNow() {
      if (this.done && this.later) { const fn = this.later.fn; this.later = null; fn(); }
    },
    // Spread evenly (not random), so it looks the same every time.
    confetti(y, more) {
      const cols = [GREEN, GOLD, C.ink, C.cyan, C.pink, C.lime];
      const n = more ? 72 : 44;
      for (let i = 0; i < n; i++) {
        const ang = -Math.PI / 2 + ((i % 16) / 15 - 0.5) * 2.8, sp = 120 + (i * 37 % 140);
        const b = { x: BX + ((i * 53) % 220) - 110, y, dx: Math.cos(ang) * sp, dy: Math.sin(ang) * sp - 60, k: 0, c: cols[i % cols.length], r: i, big: i % 3 === 0 };
        this.burst.push(b);
        tween(b, { k: 1 }, 1300, { ease: 'linear', done: () => { this.burst = this.burst.filter((q) => q !== b); } });
      }
    },
    // For "Challenge a friend": a message that names the ladder.
    shareText(s) {
      const r = this.last;
      if (!r || r.pts !== s.score) return null;
      return (r.day ? 'I climbed today\'s jurtu.com Word Ladder, ' : 'I climbed a jurtu.com Word Ladder, ')
        + up(r.start) + ' to ' + up(r.target) + ', in ' + plural(r.n, 'step') + ' (par ' + r.par + ') for ' + r.pts.toLocaleString('en') + ' points 🪜 Can you beat it?';
    },
    key(e, down) {
      if (!down || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space' || e.key === '?') { e.preventDefault(); if (!e.repeat) this.useHint(); return; }
      if (e.key === 'Enter') { e.preventDefault(); this.type('>'); } else if (e.key === 'Backspace') { e.preventDefault(); this.type('<', e.repeat); } else if (/^[a-zA-Z]$/.test(e.key)) this.type(e.key);
    },
    // A letter is typed when the finger lands, not when it lifts: with two thumbs the second one often lands before the
    // first has lifted. fresh: a finger just landed, so sliding it over the keys doesn't type more.
    press(down) { this.fresh = down; },
    point(p) {
      this.ptr = p;
      if (!this.fresh) return;
      this.fresh = false;
      const k = this.keyAt(p.x, p.y); if (k) { this.type(k); this.pressed = { k, a: 1 }; tween(this.pressed, { a: 0 }, 200); }
    },
    // The buttons cost points or steps, so they wait for the finger to lift: slide off one to change your mind.
    tap() {
      const p = this.ptr; if (!p) return;
      const on = (b) => p.x >= b.x - 4 && p.x <= b.x + b.w + 4 && p.y >= b.y - 4 && p.y <= b.y + b.h + 6;
      if (on(BTN.undo)) { this.undo(); return; }
      if (on(BTN.hint)) { if (this.t - this.hintAt < 0.6) return; this.hintAt = this.t; this.useHint(); return; } // A double tap buys one hint.
      if (on(BTN.quit)) this.giveUp();
    },
    keyRects() {
      if (this.rects) return this.rects;
      const out = [];
      KEYS.forEach((row, ri) => {
        const total = row.split('').reduce((s, k) => s + (k === '>' || k === '<' ? BIG : KW), 0) + (row.length - 1) * KG;
        let x = KX - total / 2;
        for (const k of row) { const w = k === '>' || k === '<' ? BIG : KW; out.push({ k, x, y: KY + ri * (KH + 6), w, h: KH }); x += w + KG; }
      });
      return (this.rects = out);
    },
    keyAt(x, y) {
      // A touch just between two keys still counts for the nearest one.
      let best = null, bd = 18;
      for (const r of this.keyRects()) {
        const dx = Math.max(r.x - x, 0, x - r.x - r.w), dy = Math.max(r.y - y, 0, y - r.y - r.h), d = Math.hypot(dx, dy);
        if (d < bd || (d === 0 && bd > 0)) { best = r; bd = d; if (d === 0) break; }
      }
      return best && best.k;
    },
    update(dt) {
      if (!this.done) this.t += dt;
      if (this.later && (this.later.t -= dt) <= 0) { const fn = this.later.fn; this.later = null; fn(); }
    },

    /* ---------- Drawing ---------- */
    button(b, on, color) {
      ctx.fillStyle = on ? color : '#241d36'; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = on ? C.bg : '#6d6390'; ctx.font = font(10);
      ctx.fillText(b.t, b.x + b.w / 2, b.y + b.h / 2 + 1);
    },
    // One row of 4 tiles. kind: 'start', 'goal', 'step', 'hint', 'input' or 'reveal'. from: the word before (to mark the changed letter).
    row(y, word, kind, from, scale = 1, dx = 0) {
      for (let i = 0; i < 4; i++) {
        const x = GX + i * (TILE + GAP) + dx, ch = word[i] || '';
        const hop = kind === 'goal' ? this.goalHop[i].y : 0;
        ctx.save(); ctx.translate(x + TILE / 2, y + TILE / 2 + hop); ctx.scale(scale, scale);
        const right = ch && kind !== 'start' && kind !== 'goal' && kind !== 'input' && ch === this.target[i];
        let fill = DARK, edge = EDGE, ink = C.ink;
        if (kind === 'start') { fill = '#1d3440'; edge = C.cyan; }
        else if (kind === 'goal') { fill = this.solved ? GREEN : '#3a2f14'; edge = GOLD; ink = this.solved ? C.ink : '#ffd75a'; }
        else if (kind === 'input') edge = ch ? '#8d82b3' : '#4a4166';
        else if (right) { fill = GREEN; edge = GREEN; }
        if (kind === 'hint' || kind === 'reveal') edge = right ? GREEN : C.violet;
        ctx.fillStyle = fill; ctx.fillRect(-TILE / 2, -TILE / 2, TILE, TILE);
        ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.strokeRect(-TILE / 2 + 1, -TILE / 2 + 1, TILE - 2, TILE - 2);
        // The letter that changed in this step gets an amber bar under it.
        if (from && ch && from[i] !== ch && kind !== 'input') { ctx.fillStyle = C.amber; ctx.fillRect(-TILE / 2 + 6, TILE / 2 - 6, TILE - 12, 3); }
        if (ch) { ctx.fillStyle = ink; ctx.font = font(18); ctx.fillText(up(ch), 0, 2); }
        else if (kind === 'input' && from) {
          // Empty spots show the word above faintly, so you can see what to keep.
          ctx.globalAlpha *= 0.22; ctx.fillStyle = C.ink; ctx.font = font(18); ctx.fillText(up(from[i]), 0, 2); ctx.globalAlpha = this.show.a;
        }
        ctx.restore();
      }
    },
    draw() {
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      this.button(BTN.undo, !this.done && this.steps.length > 0, C.cyan);
      this.button(BTN.hint, !this.done, GOLD);
      const armed = this.quitArmed && this.t - this.quitArmed <= 3;
      this.button(BTN.quit, !this.done, armed ? C.pink : '#8d82b3');
      // The info line: daily or practice, par, steps so far and the time.
      ctx.font = font(8); ctx.fillStyle = C.muted;
      const what = this.day ? 'DAILY ' + new Date(this.day + 'T12:00:00Z').toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }).toUpperCase() : 'PRACTICE';
      const par = what + '  ·  PAR ' + this.par, now = 'STEPS ' + this.steps.length + '  ·  ' + clock(this.t), hints = this.hints ? plural(this.hints, 'HINT').toUpperCase() : '';
      if (W > H) { ctx.fillText(par, KX, INFO); ctx.fillText(now + (hints && '  ·  ' + hints), KX, INFO + 20); } // Sideways: two lines, there is less room beside the ladder.
      else { ctx.fillText(par + '  ·  ' + now, KX, INFO); ctx.fillText(hints, 246, 24); }
      ctx.globalAlpha = this.show.a;
      // The ladder's two rails and its rungs, behind the words.
      const RL = GX - 14, RR = GX + 4 * TILE + 3 * GAP + 14;
      ctx.fillStyle = '#2a2240';
      ctx.fillRect(RL - 2, TOP - 6, 4, GOAL_Y - TOP + TILE + 12); ctx.fillRect(RR - 2, TOP - 6, 4, GOAL_Y - TOP + TILE + 12);
      for (let i = 0; i <= SLOTS + 1; i++) ctx.fillRect(RL, TOP + i * PITCH + TILE / 2 - 2, RR - RL, 4);
      // Small labels to the left of the start and goal words.
      ctx.textAlign = 'right'; ctx.font = font(7);
      ctx.fillStyle = C.cyan; ctx.fillText('START', GX - 22, TOP + TILE / 2);
      ctx.fillStyle = GOLD; ctx.fillText('GOAL', GX - 22, GOAL_Y + TILE / 2);
      ctx.textAlign = 'center';
      this.row(TOP, this.start, 'start');
      // The rows in between: your steps and the row you type in. If there are more than fit, the oldest scroll away.
      let rows;
      if (this.reveal) rows = this.reveal.slice(1, -1).map((w, i) => ({ w, kind: 'reveal', from: this.reveal[i] }));
      else {
        rows = this.steps.filter((s) => s.w !== this.target).map((s) => ({ w: s.w, kind: s.hinted ? 'hint' : 'step', from: s.from, s: s.s }));
        if (!this.done) rows.push({ w: this.input, kind: 'input', from: this.top() });
      }
      const hidden = Math.max(0, rows.length - SLOTS);
      rows.slice(hidden).forEach((r, i) => {
        const y = TOP + (i + 1) * PITCH;
        this.row(y, r.w, r.kind, r.from, r.s ? r.s.k : 1, r.kind === 'input' ? Math.sin(this.shakeRow.dx * 30) * 10 * this.shakeRow.dx : 0);
        ctx.font = font(7); ctx.fillStyle = r.kind === 'reveal' ? C.violet : '#6d6390'; ctx.textAlign = 'left';
        const n = hidden + i + 1;
        ctx.fillText(r.kind === 'input' ? '' : r.kind === 'hint' ? n + ' HINT' : String(n), RR + 10, y + TILE / 2);
        ctx.textAlign = 'center';
      });
      if (hidden) { ctx.font = font(7); ctx.fillStyle = C.muted; ctx.textAlign = 'right'; ctx.fillText('+' + hidden + ' ▲', GX - 22, TOP + PITCH + TILE / 2); ctx.textAlign = 'center'; }
      this.row(GOAL_Y, this.target, 'goal', this.solved ? this.steps.length > 1 ? this.steps[this.steps.length - 2].w : this.start : null);
      ctx.globalAlpha = 1;
      for (const b of this.burst) {
        const t = b.k * 0.9, x = b.x + b.dx * t, y = b.y + b.dy * t + 300 * t * t;
        ctx.globalAlpha = 1 - b.k; ctx.fillStyle = b.c;
        ctx.save(); ctx.translate(x, y); ctx.rotate(b.r + b.k * 8); if (b.big) ctx.fillRect(-6, -4, 12, 8); else ctx.fillRect(-4, -3, 8, 6); ctx.restore();
      }
      ctx.globalAlpha = 1;
      if (this.flash.a > 0.01) { ctx.fillStyle = 'rgba(120,220,140,' + this.flash.a + ')'; ctx.fillRect(0, 0, W, H); }
      if (this.msgA.a > 0.01) {
        ctx.globalAlpha = Math.min(1, this.msgA.a * 1.5);
        ctx.save(); ctx.translate(KX, MY); ctx.scale(this.msgA.s, this.msgA.s);
        ctx.font = font(10); const tw = Math.min(W - 8, ctx.measureText(this.msg).width + 28);
        ctx.fillStyle = C.ink; ctx.fillRect(-tw / 2, -13, tw, 26);
        ctx.fillStyle = C.bg; ctx.fillText(this.msg, 0, 1, W - 20);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      for (const r of this.keyRects()) {
        const hit = this.pressed && this.pressed.k === r.k ? this.pressed.a : 0;
        ctx.fillStyle = r.k === '>' ? '#3f7a4c' : '#4a4166';
        ctx.fillRect(r.x, r.y + hit * 2, r.w, r.h);
        if (hit) { ctx.fillStyle = 'rgba(255,255,255,' + hit * 0.3 + ')'; ctx.fillRect(r.x, r.y + hit * 2, r.w, r.h); }
        ctx.fillStyle = C.ink; ctx.font = font(r.k === '>' || r.k === '<' ? 8 : 12);
        ctx.fillText(r.k === '>' ? 'ENTER' : r.k === '<' ? 'DEL' : r.k, r.x + r.w / 2, r.y + r.h / 2 + 1 + hit * 2);
      }
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    },
  };

  Arcade.register('ladder', ladder);
  if (/[?&]laddertest\b/.test(location.search)) { window.ladderGame = ladder; window.ladderWay = bestWay; } // For tests and screenshots.
})();
