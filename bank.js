// Lionfill answer bank: meaning-based answers layered over filler.js's rules.
// Reads the question's topic words; never answers things that are the person's own call
// (essays, family, experience, criminal history, clearance, consent).
(() => {
  if (globalThis.JABank) return;
  const low = (s) => String(s == null ? '' : s).toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

  // ---------- The job's company and location (tests set window.__co / window.__loc) ----------
  const pageCo = () => { try { if (typeof window.__co === 'string') return window.__co; } catch {} return ''; };
  let locCache = { at: 0, v: '' };
  const pageLoc = () => {
    try { if (typeof window.__loc === 'string') return window.__loc; } catch {}
    if (Date.now() - locCache.at < 3000) return locCache.v;
    let v = '';
    try {
      for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
        const j = JSON.parse(s.textContent); const list = Array.isArray(j) ? j : [j];
        for (const x of list) {
          const jl = x && x.jobLocation; const one = Array.isArray(jl) ? jl[0] : jl;
          const a = one && one.address;
          if (a) { v = [a.addressLocality, a.addressRegion, a.addressCountry && (a.addressCountry.name || a.addressCountry)].filter(Boolean).join(', '); break; }
        }
        if (v) break;
      }
      if (!v) {
        const el = document.querySelector('.location,[class*="job-location" i],[class*="jobLocation" i],[data-qa*="location" i],[data-automation-id="locations"],.posting-categories .location,[class*="_location" i]');
        if (el) v = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      }
    } catch {}
    locCache = { at: Date.now(), v };
    return v;
  };

  // ---------- Places ----------
  const STATES = { AL: 'alabama', AK: 'alaska', AZ: 'arizona', AR: 'arkansas', CA: 'california', CO: 'colorado', CT: 'connecticut', DE: 'delaware', DC: 'district of columbia', FL: 'florida', GA: 'georgia', HI: 'hawaii', ID: 'idaho', IL: 'illinois', IN: 'indiana', IA: 'iowa', KS: 'kansas', KY: 'kentucky', LA: 'louisiana', ME: 'maine', MD: 'maryland', MA: 'massachusetts', MI: 'michigan', MN: 'minnesota', MS: 'mississippi', MO: 'missouri', MT: 'montana', NE: 'nebraska', NV: 'nevada', NH: 'new hampshire', NJ: 'new jersey', NM: 'new mexico', NY: 'new york', NC: 'north carolina', ND: 'north dakota', OH: 'ohio', OK: 'oklahoma', OR: 'oregon', PA: 'pennsylvania', RI: 'rhode island', SC: 'south carolina', SD: 'south dakota', TN: 'tennessee', TX: 'texas', UT: 'utah', VT: 'vermont', VA: 'virginia', WA: 'washington', WV: 'west virginia', WI: 'wisconsin', WY: 'wyoming' };
  const EASTERN = ['CT', 'DE', 'DC', 'FL', 'GA', 'ME', 'MD', 'MA', 'MI', 'NH', 'NJ', 'NY', 'NC', 'OH', 'PA', 'RI', 'SC', 'VT', 'VA', 'WV'];
  const titleCase = (s) => String(s).replace(/\b\w/g, (c) => c.toUpperCase());
  const NEAR_NYC = /new york|\bnyc\b|\bny (office|hq|headquarters)\b|manhattan|brooklyn|bronx|queens|staten island|long island city|jersey city|hoboken|newark|bayonne|weehawken|union city|west new york|secaucus|harrison|kearny|carlstadt|east rutherford|rutherford|lyndhurst|hackensack|fort lee|edgewater|teaneck|paramus|englewood cliffs|montclair|bloomfield|clifton|passaic|elizabeth|union, ?nj|livingston|parsippany|morristown|florham park|short hills|summit|berkeley heights|iselin|edison|woodbridge|rahway|linden|cranford|westfield|mahwah|ramsey|wayne|totowa|little falls|nutley|belleville|maplewood|millburn|roseland|whippany|white plains|yonkers|stamford|greenwich|tri.?state/i;
  const MY_METRO = (P) => /jersey city|hoboken|newark|new york|brooklyn|bayonne|weehawken|union city/.test(low(P.city));
  const COUNTRY_RE = /\b(canada|mexico|brazil|argentina|chile|colombia|peru|uruguay|costa rica|united kingdom|\buk\b|england|britain|scotland|wales|northern ireland|ireland|germany|deutschland|france|spain|portugal|italy|netherlands|belgium|switzerland|austria|poland|czech|czechia|slovakia|hungary|romania|bulgaria|greece|cyprus|serbia|croatia|slovenia|ukraine|lithuania|latvia|estonia|finland|sweden|norway|denmark|iceland|israel|turkey|t[uü]rkiye|egypt|south africa|nigeria|kenya|ghana|uganda|tanzania|rwanda|malawi|zambia|morocco|uae|united arab emirates|dubai|abu dhabi|saudi|qatar|india|pakistan|bangladesh|sri lanka|nepal|singapore|malaysia|indonesia|philippines|vietnam|thailand|china|hong kong|taiwan|japan|korea|australia|new zealand|emea|apac|latam)\b/;
  const CITY_FOREIGN = /\b(london|manchester|bristol|cardiff|edinburgh|glasgow|dublin|cork|berlin|munich|m[uü]nchen|hamburg|frankfurt|cologne|d[uü]sseldorf|paris|lyon|madrid|barcelona|lisbon|porto|milan|rome|amsterdam|rotterdam|utrecht|brussels|zurich|geneva|vienna|warsaw|krakow|wroc[lł]aw|prague|budapest|bucharest|sofia|athens|tel aviv|istanbul|stockholm|oslo|copenhagen|helsinki|tallinn|riga|vilnius|kaunas|kyiv|toronto|vancouver|montreal|montr[eé]al|ottawa|calgary|edmonton|waterloo|mexico city|guadalajara|s[aã]o paulo|bogot[aá]|buenos aires|santiago|lima|bangalore|bengaluru|hyderabad|pune|mumbai|delhi|gurugram|gurgaon|noida|chennai|kolkata|karachi|lahore|manila|singapore|jakarta|kuala lumpur|ho chi minh|bangkok|tokyo|osaka|nagoya|seoul|shanghai|beijing|shenzhen|sydney|melbourne|brisbane|adelaide|perth|auckland|cape town|johannesburg|nairobi|lagos|accra|cairo|dubai)\b/;
  const PROVINCE_RE = /\b(ontario|british columbia|alberta|quebec|qu[eé]bec|manitoba|saskatchewan|nova scotia|new brunswick|bavaria|bayern|catalonia|ile.de.france|karnataka|maharashtra|telangana|tamil nadu|haryana|gujarat|new south wales|victoria, au|queensland)\b/;
  function jobForeign() {
    const L = pageLoc(); if (!L) return false;
    const l = low(L).replace(/new mexico|new england|new south/g, ' ');
    if (/\b(united states|usa|u\.s\.|\bus\b|remote,? us|us remote|us-remote|north america|americas)\b/.test(l)) return false;
    if (Object.values(STATES).some((n) => l.includes(n))) return false;
    if (/(^|,|\s)(AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)(\s|,|$)/.test(L.replace(/,? or remote/gi, '')) && !COUNTRY_RE.test(l)) return false;
    return COUNTRY_RE.test(l) || CITY_FOREIGN.test(l) || PROVINCE_RE.test(l);
  }
  const facts = (P) => {
    const st = String(P.state || '').toUpperCase().slice(0, 2);
    return { st, stateName: STATES[st] || low(P.state), city: low(P.city), metro: MY_METRO(P), auth: /^y/i.test(P.workAuthorized || ''), sponsor: /^y/i.test(P.needsSponsorship || '') };
  };
  const fullAddress = (P) => { const st = String(P.state || '').toUpperCase(); const street = P.street || (P.address && P.address.street) || ''; return [street, [P.city, [st, P.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean).join(', '); };
  const hasStreet = (P) => !!(P.street || (P.address && P.address.street));
  const degreeText = (P) => low(JSON.stringify(P.degree || '') + ' ' + JSON.stringify(P.education || ''));
  const englishLevel = (P) => { const en = (P.languages || []).find((l) => /english/i.test(l.name || l)); return low((en && (en.level || en.proficiency || en.speaking || en.writing)) || ''); };

  // US Eastern time among options: plain "Eastern" first, then ET/EST, then UTC-5; never Eastern European/Australian
  const ET_OPT = (o) => { o = low(o); if (/europe|australia|\beet\b|aest|atlantic|brazil|argentin/.test(o)) return 0; if (/^(us )?eastern\b|eastern (standard |daylight )?time/.test(o)) return 4; if (/\b(et|est|edt)\b|us.?eastern|new york|america\/new_york/.test(o)) return 3; if (/(gmt|utc) ?[-−–] ?0?5\b/.test(o)) return 2; if (/(gmt|utc) ?[-−–] ?0?4\b/.test(o) && /eastern|edt/.test(o)) return 1; return 0; };
  const ET_PICK = (O) => { let best = -1, sc = 0; O.forEach((o, i) => { const v = ET_OPT(o); if (v > sc) { sc = v; best = i; } }); return best; };

  // ---------- 1. Questions Lionfill never answers ----------
  const GUARDS = [
    /(partnership|referral|promo|access|invite|invitation|discount|employee|university|campus|event) code|\bprovider\b|\bcarrier\b|^have you (previously |ever )?worked (in|with) (roles?|positions?|a role|an? (fully|remote|hybrid|early|global)|environments?|teams?|companies)/,
    /^have you (ever )?(worked|been employed) (at|for|in|with) (an?|any) (?!company|subsidiary)|^how (are|do|would|have|did|will) you (use|using|approach|handle|manage|deal|define|feel|stay|keep|measure|prioriti|leverage|apply|think)/,
    /^(what|is there) (else|anything else)|anything else (you|we)|not (reflected|included|shown) (on|in) your/,
    /^(what|which) (interests|excites|attracts|draws|motivates|appeals to|inspired) you|^why (do|are|would) you (want|interested|like|apply)|^why (the company|this (role|company|position|team))|^tell us (about|why|what)|^describe (a|an|your|how|what|the)|^what (makes|made|drew) you|^what (would|will|can) you (bring|contribute)/,
    /famil(y|ial)|relative|household member|close personal relationship|relationship to (a |any )?(current|existing)|related to|in a (personal )?relationship with|spouse|partner of a/,
    /deloitte|kpmg|pwc|ernst|\bauditors?\b|government (entity|official)|government or|state.owned|public official|sister brand|partner practice|employed by a .{0,30}partner|vendor of|sec auditor|independence requirements/,
    /^(?!.*(sponsor|require assistance|assistance from)).*(citizen(ship)? of|citizenship\b)|countries of which|export (control|licens)|\bitar\b|permanent resident in any/,
    /by typing my name|typing your (full )?name|indicate your agreement|e ?signature|signature|^i (certify|attest|confirm|acknowledge|agree|understand|hereby)|confirm that everything|acknowledge(ment)?$/,
    /consent|opt.?in|\bsms\b(?! assist)|whatsapp|text messag|retain my (personal )?data|future (job )?opportunit|talent (pool|community)|email updates|receive updates/,
    /limitations?\b|restrictions? (on|to) relocat/,
    /^(why|describe|please describe|briefly describe|tell us|give an example|what excites|if you could|how would you (improve|handle|approach|go about|solve|use)|aside from work|share a|walk us|explain)|please explain|explain below|in \d+ words|cover letter/,
    /licen[cs]e|nmls|cpa\b|doctor of|board certif|rotational|weekend|holiday|overtime|night shift|travel (up to )?\d|lift \d|background check|drug (test|screen)|onboard in.?person/,
    /how many years|years of (relevant )?(professional )?experience|experience (with|in|using|leading|working|performing|as|managing|selling)|proficien(t|cy) (in|with) (?!(the )?(each|english|spanish|hindi|french|german|portuguese|italian|mandarin|arabic|japanese|korean))|have you (personally|regularly|ever (used|led|built|managed|sold))/,
    /location cost tier|which (office|location|hub)s? are you applying|job code|requisition|which role|which position/,
    /lgbt|sexual orientation|age range|what is your age|date of birth|age group|age bracket|neurodiver|parents|guardians|transgender|first.generation|religion/,
    /^(?!.*(hear|learn) about).*((^|[^p])referred|refer you|referral|influence you to apply|know any(one)? (current|who works))/,
    /know(n)? (someone|anyone|a current|any current)|acquainted with/,
    /non.?compete|non.?solicit|agreement\(s\)|restrictive covenant|bound by/,
    /^if (yes|so|you (need|require|answered|selected (?!for)|said|chose|have been|are on|hold))\b|^if (you|your|yes|so|not|located|other|applicable)\b(?!.{0,90}\b(would|will|do|are|can) you\b)(?!.{0,90}what is your)|^if (offered|an offer|selected|hired)(?!.{0,80}(would|will|are|can|what|when|how) )/,
    /school are you currently attending|currently (pursuing|enrolled)|undergraduate gpa|class rank|\bsat\b|act score/,
    /country of (origin|birth)|nationality|place of birth|ethnic origin|\bnational origin/,
    /preferred last name|middle name|maiden|name pronunciation|nickname/,
    /salary history|current (base|salary|compensation|total comp|ctc)|current (fixed|variable)|current.{0,10}(drawn|gross|net) salary/,
  ];

  // ---------- 2. Other wordings rewritten into ones filler.js already understands ----------
  const REWRITE = [
    [/^(?!.*\b(do not|don't|without) (re)?quir)(will|do|would|are|is) (you|there|it) .{0,40}(need|require|requiring|need to|participate|file|petition)\b.{0,80}(visa|work authori[sz]ation|immigration|h-?1b|\bopt\b|petition|green card)|employment.based (visa|immigration)/, 'Will you now or in the future require sponsorship?'],
    [/sponsor|require (a )?(work(ing)? )?(authorization|visa)|assistance from (your |an |the )?employer to (secure|obtain)|immigration (case|petition|support)|work permit visa or|right to work support|take any action to obtain extend|employment visa status/, 'Will you now or in the future require sponsorship?'],
    [/(legally )?(authori[sz]ed|eligible|permitted|entitled|allowed) to (lawfully |legally )?(work|accept employment|be employed)|legally able to work|right to work|work authori[sz]ation|employment eligibility|legal right to work|eligible for employment/, 'Are you legally authorized to work in the United States?'],
    [/(desired|expected|target|requested) (annual |base |yearly |total )*(base )?(pay )?(salary|compensation|pay|wage|rate)|salary (expectation|requirement|range)|compensation (expectation|requirement|target|range)|pay (expectation|requirement|range)|what (are|is) your (salary|compensation|pay)|expectations? (for|on|regarding) (salary|compensation|pay)/, 'What are your salary expectations?'],
    [/notice period|when (can|could|would) you (start|begin|join)|available to (start|begin|join)|earliest (start|available|possible)|start date|availability to (start|begin|join)|how soon (can|could|are)|date (available|of availability)|when are you available/, 'When can you start?'],
    [/(how|where) did you (first )?(hear|learn|find out|come across|discover|find)|how did you (find|learn about) (us|this)|source of (this )?application|referral source|where did you see/, 'How did you hear about us?'],
    [/relocat/, 'Are you willing to relocate?'],
    [/(18|eighteen) years|age of (18|majority)|legal (working )?age|over 18|18 or older|of legal age/, 'Are you at least 18 years of age?'],
  ];

  // ---------- 3. Name / contact fields written in other languages ----------
  const FOREIGN_FIELDS = [
    [/^(名|名字|姓名|first name \/ 名|nome|prénom|prenom|nombre|vorname|voornaam)$/, 'firstName'],
    [/^(voorkeursvoornaam)$/, 'preferredName'],
    [/^(locatie|standort|ubicaci[oó]n|localit[eé]|localização)$/, 'location'],
    [/^(姓|last name \/ 姓|sobrenome|apelido|nom|nom de famille|apellidos?|nachname|cognome|achternaam)$/, 'lastName'],
    [/^(电子邮件|邮箱|e-?mail|correo( electr[oó]nico)?|adresse e-?mail|courriel|e-?mail-adresse)$/, 'email'],
    [/^(电话|手机|telefone|celular|t[eé]l[eé]phone|tel[eé]fono|telefon|telefono|handy|telefonnummer|cellulare|telefoon)$/, 'phone'],
    [/^(公司|empresa|entreprise|unternehmen|azienda|soci[eé]t[eé])$/, 'currentCompany'],
    [/^(职位|cargo|poste|position actuelle|aktuelle position)$/, 'currentTitle'],
    [/^(pr[eé]nom pr[eé]f[eé]r[eé]|nom pr[eé]f[eé]r[eé]|nombre preferido|nome preferido|bevorzugter (vor)?name|rufname)$/, 'preferredName'],
  ];

  const SENSITIVE = /convicted|felony|misdemeanor|criminal|offen[cs]es?\b|arrest|charged with|pled guilty|narcotic|illegal drug|terminated|fired from|discharged|asked to resign|forced to resign|debarred|excluded from|(license|certificate|certification).{0,40}(revoked|suspended|denied)/;
  const LANGS = /\b(spanish|french|german|italian|portuguese|mandarin|chinese|cantonese|japanese|korean|arabic|russian|dutch|hebrew|vietnamese|tagalog|polish|turkish|swedish|greek|danish|norwegian|finnish|czech|romanian|hungarian|ukrainian|swahili|thai|indonesian|malay)\b/;

  // ---------- 4. Meaning layer: which saved fact a question is about ----------
  // Returns undefined when it has nothing to say, null when the question must be left for the person
  const meaning = function (q, ql, opts0, O, P) {
    if (/\bhow many years\b|\byears (of|in|have you|working|worked)\b|\bnumber of years\b/.test(ql) && !/gpa|graduat|\bold\b|\bage\b|visa|resid|live|lived|located|degree|diploma/.test(ql)) return null;
    const F = facts(P);
    const st = F.st;
    const yesI = O.findIndex((o) => /^yes\b/.test(o)), noI = O.findIndex((o) => /^no\b/.test(o)), yn = yesI >= 0 && noI >= 0;
    const pick = (i) => (i >= 0 ? { key: 'fact', value: opts0[i] } : null);
    const L = pageLoc(), Ll = low(L);
    const usP = /united states/i.test(P.country || 'United States');

    // never answered for you
    if (/plan(ning|s)? to (relocate|move)|intend to (relocate|move)|moving in the next/.test(ql)) return null;
    if (/^if (not|under|you are not|you're not|you are under|younger)\b.{0,30}(18|age|years old|minor)/.test(ql)) return null;
    if (SENSITIVE.test(ql) || /clearance/.test(ql)) return null;
    if (/pass ?word|passcode|\bpin\b/.test(ql) && !/\blink\b|\burl\b/.test(ql)) return null;
    if (/^(do|are|have) you\b/.test(ql) && /(perform|do|currently) (any )?work (in|for) (the )?(u\.?s\.? )?(federal |state |local )?government|\bgovernment (employee|contractor|work)/.test(ql)) return null;
    if (/^(describe|explain|tell us|walk us|share an? (example|time)|give an? example)\b|personally (owned|managed|led|generated|closed)/.test(ql)) return null;
    if (/^name a (time|situation|project|moment|challenge|example)|^in your current (role|position|job),? (do|did|have|how)/.test(ql)) return null;
    if (/streetwear|\band why\b|\bwhy\s*$|^top \d|^(what is |what's )?your favou?rite/.test(ql)) return null;
    if (/\b(i )?(currently )?(sell|sold|cover|covered|manage|managed) (or have (sold|covered|managed) )?(in|to) (the following|these)|territor(y|ies) (do )?you (cover|sell|manage)/.test(ql)) return null;
    if (/^(is|are) (your|the) .{0,25}negotiable|^(are you|how) (open|flexible) (to|on|with|about) (negotiat|.{0,15}(notice|start date|salary))/.test(ql)) return null;
    if (/expiration|expire|time.limited|temporary (work )?(authori|visa|status)/.test(ql) && /authori[sz]ation|work (permit|status)|visa/.test(ql) && !/sponsor/.test(ql)) return null;
    if (/\b(please )?state (open|below|here|n\/a|none)\b|if open,? state/.test(ql)) return null;
    if (/\bi (also )?(understand|acknowledge|agree|certify|attest|consent)\b/.test(ql) && !/\?/.test(q)) return null;
    if (!opts0.length && /referee|reference'?s? (name|email|phone)|^reference \d/.test(ql)) return null;
    if (/(you have|you've|have you) (personally )?(generated|closed|sourced|sold|managed|led|built|grown|booked|carried|owned|launched)/.test(ql) && /how (much|many)|what is the (most|largest|biggest|highest)|amount|size|\$|arr|revenue|quota|team/.test(ql)) return null;
    if (/^(have|do) you (previously |ever )?(worked|work) with\b/.test(ql) && /(products?|businesses|marketplaces|tools?|platforms?|systems?|software|clients|customers|data|technolog)/.test(ql) && !/(employed|worked) (at|for|by)/.test(ql)) return null;
    if (yn && /^(have you|do you have)( (previously|ever|any))? (worked|work experience|experience) (in|within) (the |a |an )?.{0,60}(industry|field|sector|space|market|environment|setting|role|capacity)\b/.test(ql)) return null;
    if (/credential|licen[cs]ed|licen[cs]es? (in|for)|hold .{0,20}licen[cs]e|certified in/.test(ql) && !/driver/.test(ql)) return null;
    if (/additional compensation/.test(ql) || (/variable compensation/.test(ql) && !/salary|\bbase\b|total/.test(ql)) || (/\bote\b|on.target|(bonus|commission|equity) (compensation|grant|package|expectation|target|plan)/.test(ql) && !/salary|base|compensation|\bpay\b|expectation/.test(ql))) return null;
    if (/relocation (assistance|package|support|benefits?|reimbursement)/.test(ql) && /^(will|would|do|are) you (need|require|request|want|be (needing|requiring|requesting))/.test(ql)) return null;
    if (yn && /\b(f-?1|j-?1|opt|cpt|stem opt|student visa|h-?1b|tn visa|e-?3|l-?1|temporary work authori)\b/.test(ql) && /^(are you|do you)\b/.test(ql) && !/sponsor/.test(ql)) return null;
    // other languages: a language you don't have gets "none" if offered, otherwise left
    { const m = ql.match(LANGS);
      if (m && !(P.languages || []).some((l) => low(l.name || l) === m[1])) {
        if (opts0.length && !yn) { const i = O.findIndex((o) => /\bnone\b|no proficiency|not proficient|^no\b|do not speak/.test(o)); return i >= 0 ? pick(i) : null; }
        if (yn && /fluen|speak|proficien|native|bilingual/.test(ql) && !/english/.test(ql.replace(m[1], ''))) return pick(noI);
        if (yn && /english and|and english|both/.test(ql)) return pick(noI);
      }
    }
    // connections / experience / hours / preferences are yours to say
    if (/connection to|connections at|know (anyone|someone)|worked with anyone/.test(ql)) return null;
    if (yn && /^(have you|do you have) (worked on|managed|led|built|experience|hands.on|direct experience|prior experience)/.test(ql)) return null;
    if (/^how do you\b/.test(ql)) return null;
    if (/\d{1,2} ?(am|pm|:\d\d).{0,20}(pacific|pt|pst|mountain|central|ct|cst|est|et\b)/.test(ql) && !/eastern|\best\b|\bet\b/.test(ql)) return null;
    if (/(office|work) (preference|location preference)|prefer to work (from|in)/.test(ql) && !/state|country/.test(ql)) return null;
    if (/previous employer.{0,25}before|before your (most recent|current)|employer prior to|prior to your (current|most recent)/.test(ql)) return null;
    if (/^have you (ever )?worked on\b/.test(ql)) return null;
    if (/would you like to work (at|in|from)|office ?\/ ?city|which office would you|preferred (office|work location)/.test(ql)) return null;
    if (/veterinary|vet school|medical school|nursing school|law school/.test(ql)) return null;
    if (/able to be based in|based out of/.test(ql) && jobForeign()) return null;

    // address pieces
    if (!opts0.length && /\bcounty\b/.test(ql) && !/address|country/.test(ql)) return null;
    if (!opts0.length && (/(address (line )?(2|two)|line 2)\b/.test(ql) || /^(apt|apartment|suite|unit)\b/.test(ql)) && !P.street2) return null;
    if (!opts0.length && /\b(address )?line ?1\b|\baddress ?1\b|^(please enter your |what is your )?(current |home )?street( address)?\b(?!.{0,30}city)/.test(ql) && hasStreet(P)) return { key: 'street', value: P.street || P.address.street };
    if (!opts0.length && /^(mailing |home |primary |residential |permanent |current )?address (state|province|state ?\/ ?province)$/.test(ql) && P.state) return { key: 'state', value: P.state };
    if (!opts0.length && /^(mailing |home |primary |residential |permanent |current )?address (city|town)$/.test(ql) && P.city) return { key: 'city', value: P.city };
    if (!opts0.length && /^(mailing |home |primary |residential |permanent |current )?address (zip|postal)( code)?$/.test(ql) && P.zip) return { key: 'zip', value: P.zip };
    if (!opts0.length && /^(zip|zipcode|zip code|postcode|post code|5 digit zip code)$/.test(ql) && P.zip) return { key: 'zip', value: P.zip };
    if (!opts0.length && /zip|postal code|postcode/.test(ql) && /(you('| a)re|you are) (based|located)|where you (live|reside)|your (home|current)|intend to work/.test(ql) && !/city|state|address/.test(ql) && P.zip) return { key: 'zip', value: P.zip };
    if (!opts0.length && /^(town ?\/ ?city|city ?\/ ?town|town|city ?\/ ?(county|town) ?\/ ?(province|state)|city ?\/ ?province)$/.test(ql) && P.city) return { key: 'city', value: P.city };
    if (!opts0.length && /^(what is |please (fill out|enter|provide) )?(your )?(current )?(full )?(present|current|home|residential|mailing|permanent|legal|physical)( residential| residence)? address( \(including county\))?$|^(what is )?the address of your (permanent |current )?residence$|^(please )?(enter|provide|list|share) (your )?(full |home |current |mailing |permanent |physical )?address$|^(your )?(full |complete )(current )?address$|^current full address$/.test(ql) && !/if different/.test(ql) && P.city && hasStreet(P)) return { key: 'address', value: fullAddress(P) };
    if (!opts0.length && /^what is the address (from which|where) you (plan|intend|will)/.test(ql) && P.city && hasStreet(P)) return { key: 'address', value: fullAddress(P) };
    if (!opts0.length && /\baddress\b/.test(ql) && ((/(including|with|and) (your )?(city|zip)|city,? state,? (and )?(zip|postal)|address,? city,? state|street,? (town\/)?city/.test(ql) && !/e-?mail|employer|company|school/.test(ql) && (/including|with/.test(ql) || !/(city|state|zip|postal|country|code)$/.test(ql.replace(/\.$/, '')))) || /^address,? city,? state/.test(ql)) && P.city && hasStreet(P)) return { key: 'address', value: fullAddress(P) };
    if (!opts0.length && /^(city,? state,? (and )?zip( code)?|city,? state,? (and )?postal( code)?|what is your city,? state,? and zip( code)?)$/.test(ql) && P.city) return { key: 'location', value: P.city + ', ' + st + (P.zip ? ' ' + P.zip : '') };
    if (!opts0.length && /^country( ?\/ ?region| or region)?( of residence)?\.?$|^current location \(country\)$|^(in )?what country (are you|do you) (currently )?(located|based|live|reside)( in)?$/.test(ql)) return { key: 'country', value: P.country || 'United States' };
    if (!opts0.length && /\b(state|specify|which|what) (the )?country\b/.test(ql) && /\b(located|based|reside|live)\b/.test(ql) && !/citizen|nationality|birth|passport|country (and|&|,) ?city/.test(ql)) return { key: 'country', value: P.country || 'United States' };
    if (!opts0.length && /place of residence/.test(ql) && /\(e\.?x|country/.test(ql) && P.city) return { key: 'location', value: [P.city, st, P.country || 'United States'].filter(Boolean).join(', ') };
    if (!opts0.length && /(what|which) countr(y|ies) (do )?you have (the )?(unrestricted )?right to work|countr(y|ies) (where|in which) you (are|have) (legally )?(authori[sz]ed|the right) to work/.test(ql) && F.auth && usP) return { key: 'country', value: 'United States' };
    if (!opts0.length && /^where (are|would) you (looking|planning|intending|hoping) to (work|be based) from$|^where will you (be )?work(ing)? from$/.test(ql) && P.city) return { key: 'location', value: [P.city, st].filter(Boolean).join(', ') };
    { const m = ql.match(/\b(in )?which ([a-z ]{4,20}?) (city|town|county)\b/); if (m && Object.values(STATES).includes(m[2].trim()) && F.stateName !== m[2].trim()) return null; }
    // a text box asking yes/no about living somewhere
    if (!opts0.length && /^(do|are) you (currently )?(live|reside|located|based) (in|within) ([a-z .'-]{3,30})$/.test(ql) && !/ or |relocat|commut|willing|metro|area|region/.test(ql)) {
      const place = ql.match(/(in|within) ([a-z .'-]{3,30})$/)[2].trim().replace(/^the /, '');
      const mine = [F.city, F.stateName, low(P.country || 'united states'), 'united states', 'us', 'usa'].filter(Boolean);
      return { key: 'fact', value: mine.includes(place) ? 'Yes' : 'No' };
    }

    // current employer
    if (!opts0.length && /organi[sz]ation.{0,30}currently employed|currently employed (by|with|at)\b.{0,20}(name|which|what)|^(who|what) is your current employer|^current ?\/ ?former employer$|^(current or former|current or previous) employer$/.test(ql) && (P.currentCompany || P.recentCompany)) return { key: 'employer', value: P.currentCompany || P.recentCompany };
    if (!opts0.length && /^(what|who|which|please (list|provide|share|tell us)|list|current|most recent|your)\b/.test(ql) && !/missing|updated|last (\w+ )?years|history|all (of )?your/.test(ql) && /employer/.test(ql) && /title/.test(ql) && (P.currentCompany || P.recentCompany) && (P.currentTitle || P.recentTitle)) return { key: 'employment', value: (P.currentTitle || P.recentTitle) + ', ' + (P.currentCompany || P.recentCompany) };
    if (yn && /^are you currently employed$/.test(ql) && P.currentCompany) return pick(yesI);

    // never worked at this company → No (not for "worked with", partners/customers, or a kind of company)
    if (yn && !/\bworked (hands.on |directly |closely )?(in|with|on|alongside)\b|hands.on|at least one|of the following|\b(enterprise|b2b)\b|\b(tech|software|saas|startup|start-up|similar|large|small|public|private|consulting|b2b|fintech|healthcare) (compan|firm|organi)/.test(ql) && !/\b(a|an|any|our|its) (\w+ )?(partner|customer|client|vendor|supplier|competitor)s?\b/.test(ql) && !/refer|related|relative|know|friend|family|spouse|applied|interviewed/.test(ql) &&
      /^(have|were|are) you (now,? or have you |ever |previously |currently |formerly )*(been,? )?(an? )?(employed|worked|working|contracted|a contractor|an employee|a former employee|a current employee|affiliated)((, | or )(appointed|affiliated|contracted))*\b.{0,30}\b(by|with|at|for|of)\b\s+(?!an? (start|early|small|large|similar|fast|high|fortune|public|private|non|global|remote|company|role|team|organization|agency|consult|tech|fully|hybrid)|any\b|an? (?!.{0,3}(company|subsidiary))\w|one of|another|the following)/.test((/\b(by|with|at|for) an? [A-Z]/.test(q) ? ql.replace(/\b(by|with|at|for) an? /, '$1 ') : ql).replace(/^do you (currently|now),? or (have|did) you (ever |previously |in the past,? )*,? ?/, 'have you ever ').replace(/^(do|did) you (ever |previously )?(work|worked) (for|at)\b/, 'have you ever worked $4'))) {
      if (!/federal|government|state of|city of|county|military (service|branch|status)|armed forces/.test(ql)) return pick(noI);
    }
    if (yn && /^(have you ever been|have you been|were you( ever)?|are you( currently)?|are you a (current|former|current or former)|are you a currently) (an? )?(current |former |currently )?[a-z0-9&.,' -]{1,60}? (employee|intern|contractor|team member)s?$/.test(ql) && !/customer|client|partner|vendor|federal|government|state|public|refer|related|relative|know|friend|family|spouse/.test(ql)) return pick(noI);
    if (yn && /^(previous|former|past) .{1,40} (employee|team member|associate)$/.test(ql)) return pick(noI);
    if (opts0.length >= 3 && /^have you (been,? (at any time,? )?|ever been )?(employed|worked) (by|for|at)\b/.test(ql) && !/client|customer|partner|vendor|government|federal/.test(ql)) { const i = O.findIndex((o) => /^no\b/.test(o)); if (i >= 0) return pick(i); }
    if (yn && /^have you (been|ever been) an? (previous|former|past) (employee|team member) (at|of|with)\b|^have you (previously|ever|formerly) been an? (employee|contractor|intern|team member) (of|at|with|for)\b/.test(ql) && !/client|customer|partner|vendor|government|federal/.test(ql)) return pick(noI);
    if (yn && /^have you (ever,? )?(or are you currently )?(been )?(working|worked|employed) (at|for|by)\b/.test(ql.replace(/ever, or are you currently/, 'ever')) && !/\b(tech|software|saas|startup|start-up|similar|large|small|public|private|consulting|fintech|healthcare) (compan|firm|organi)/.test(ql) && !/customer|client|partner|vendor|government|refer|related|an? [a-z]/.test(ql.replace(/ever, or are you currently/, 'ever').replace(/\b(at|for|by) an? (?=[a-z]+ (inc|llc|corp|company))/, '$1 '))) return pick(noI);
    if (opts0.length >= 2 && /(current|former|previous) .{0,20}employee|(currently|previously) (been )?employed by|^have you (previously |ever )?worked (at|for)\b|employment history|worked for an? .{0,30}company/.test(ql) && !/customer|client|partner|government|refer|related|relative|auditor|independen/.test(ql)) {
      let i = O.findIndex((o) => /^(new to|never|neither|none|not a current|no,? i (have|am) (never|not))|^i have (never|not) (worked|been employed)|^i was never employed|^no,? i am not a (former|current)|^i am not (a )?(current|former|current or former)/.test(o));
      if (i < 0 && O.filter((o) => /^i (currently|previously) (work|worked)|^(current|former|previous)\b/.test(o)).length >= 2) i = O.findIndex((o) => /^(n\/a|not applicable|neither|none)$/.test(o));
      if (i >= 0) return pick(i);
    }

    if (yn && /^have you (ever )?been an? (vendor|subcontractor|sub-contractor|supplier|consultant)\b/.test(ql) && !/government|federal/.test(ql)) return pick(noI);
    // languages
    if (yn && /(more than one|multiple|another|a second|other) language|bilingual|multilingual/.test(ql) && !LANGS.test(ql) && (P.languages || []).length >= 2) return pick(yesI);

    // within N miles / a resident of a place
    if (yn && /within (a )?\d+[- ]?(miles|mi|km|mile)/.test(ql)) {
      const txt = ql + ' ' + Ll;
      if (/relocat/.test(ql) && /^y/i.test(P.relocate || '') && !jobForeign()) return pick(yesI);
      if (NEAR_NYC.test(txt) && F.metro) return pick(yesI);
      if (!NEAR_NYC.test(txt) && /, [A-Z]{2}\b|, (california|texas|maryland|washington|virginia|colorado|georgia|florida|illinois|arizona|nevada|north carolina)/i.test(L + ' ' + q) && !/remote|;|\|/i.test(L)) return pick(noI);
    }
    if (yn) {
      const m = ql.match(/^are you an? ([a-z .'-]{3,30}) resident$|^(?:are you )?(?:currently )?resid(?:ing|e) in ([a-z .'-]{3,30})$/);
      if (m) { const place = (m[1] || m[2]).trim(); return pick(place === F.stateName || place === F.city || place === low(st) ? yesI : noI); }
    }

    // sanctioned countries
    if (yn && /(located|reside|residence|live|resident)\b.{0,80}(cuba|iran|north korea|syria|crimea|luhansk|donetsk)/.test(ql) && usP) return pick(noI);

    // degrees
    if (yn && /(completed|currently completing|have|hold|earned|obtained).{0,30}master'?s/.test(ql) && /master/.test(degreeText(P)) && !(/master'?s (degree )?in\b/.test(ql) && !(P.major && ql.includes(low(P.major).split(' ')[0])))) return pick(yesI);
    if (yn && /(minimum of |at least )?(an? )?bachelor.?s?.?( degree)/.test(ql) && !/bachelor.?s?.? degree( or (higher|above|equivalent|greater))?,? in\b|\bin (accounting|finance|engineering|computer|nursing|a related|related)|currently (enrolled|pursuing)/.test(ql) && /bachelor|master|ph\.?d|doctor/.test(degreeText(P))) return pick(yesI);
    if (yn && /^(did|have) you (attend|attended)(ed)? (any )?(college|university|post-secondary|higher education)/.test(ql) && P.degree) return pick(yesI);
    if (yn && /(completed|have|finished|obtained|hold|earned)\b.{0,20}(secondary (school |education)|high school|\bged\b)/.test(ql) && !/^have you (built|managed|led|created|designed|developed|implemented|run|owned)/.test(ql) && P.degree) return pick(yesI);
    if (opts0.length && /(highest|most recent(ly)?)( completed)?( level| form)?( of)?( completed)? (education|schooling|degree|qualification)|highest degree|degree (earned|completed|type|obtained)|education level|degree\(s\) obtained/.test(ql) && !/pursu|enrolled|currently (in|attending|studying)|\bin (accounting|finance|engineering|computer|nursing|a related|related|child|early)/.test(ql) && /master/.test(degreeText(P))) {
      const i = O.findIndex((o) => /master/.test(o) && !/some master|pursuing|in progress|currently/.test(o)); if (i >= 0) return pick(i);
      const j = O.findIndex((o) => /graduate degree|post.?graduate/.test(o) && !/under/.test(o)); if (j >= 0) return pick(j);
    }
    if (!opts0.length && !/^if\b|gpa|degree in|coursework|minor/.test(ql)) {
      const MON = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      const UG = /undergrad|bachelor/, GR = /graduate (school|studies|degree|program)|master'?s|\bmba\b/;
      if (UG.test(ql) && /\bmajor\b|field of study|area of study|concentration|subject|discipline/.test(ql) && P.ugMajor) return { key: 'major', value: P.ugMajor };
      if (UG.test(ql) && /(when|month|year|date)\b.{0,30}graduat|graduat\w*.{0,20}(date|year|month)/.test(ql) && P.ugYear) return { key: 'gradYear', value: /month/.test(ql) && P.ugMonth ? MON[+P.ugMonth] + ' ' + P.ugYear : P.ugYear };
      if (UG.test(ql) && /(where|which|what) (did you|university|college|school|institution)|(school|university|college|institution)( name)?\b/.test(ql) && !/major|when|year|month/.test(ql) && P.ugSchool) return { key: 'school', value: P.ugSchool };
      if (/^what (was|is) your graduate (major|field|program|degree)/.test(ql) && P.gradMajor) return { key: 'major', value: P.gradMajor };
      if (/^did you attend graduate school\b.{0,20}(where|which)/.test(ql)) return { key: 'school', value: P.gradSchool ? 'Yes, ' + P.gradSchool : 'No' };
    }
    if (!opts0.length && /undergrad\w* gpa|gpa.{0,25}undergrad/.test(ql) && P.gpaUndergrad && !/^if /.test(ql)) return { key: 'gpa', value: String(P.gpaUndergrad) };
    if (opts0.length >= 3 && /\bgpa\b/.test(ql) && P.gpa && !/undergrad/.test(ql)) { const g = parseFloat(P.gpa); const i = O.findIndex((o) => { const m = o.match(/(\d\.\d+)\s*[-–]\s*(\d\.\d+)/); return m && g >= +m[1] && g <= +m[2]; }); if (i >= 0) return pick(i); }
    if (opts0.length >= 2 && /(year|when).{0,30}graduat|graduat\w* year/.test(ql) && P.gradYear && !/expected|anticipated/.test(ql)) { const i = O.findIndex((o) => o.trim() === String(P.gradYear)); if (i >= 0) return pick(i); }
    if (opts0.length >= 12 && /^graduation month$|month of graduation/.test(ql) && P.gradMonth) { const names = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']; const i = O.findIndex((o) => o.startsWith(names[+P.gradMonth - 1])); if (i >= 0) return pick(i); }
    if (!opts0.length && /^(school|university|college|institution)( name)?$|^name of (your )?(school|university|college)$|^which (university|school|college) (do|did) you attend/.test(ql) && P.school) return { key: 'school', value: P.school };
    if (!opts0.length && /^(graduation|completion|graduation completion|degree completion) year$|^year of (graduation|passing)$/.test(ql) && P.gradYear) return { key: 'gradYear', value: P.gradYear };
    if (yn && P.gradYear && /graduat\w*.{0,30}between\s+(\w+\s+)?(20\d\d)\s+and\s+(\w+\s+)?(20\d\d)/.test(ql)) { const m = ql.match(/between\s+(\w+\s+)?(20\d\d)\s+and\s+(\w+\s+)?(20\d\d)/); const g = +P.gradYear; return pick(g >= +m[2] && g <= +m[4] ? yesI : noI); }

    // notice / start
    if (opts0.length >= 3 && /notice|how soon|when .{0,20}(available|able) to start|availability to (start|join)|earliest start/.test(ql) && /two weeks|2 weeks/i.test(P.startDate || '')) {
      let i = O.findIndex((o) => /(^|\b)(2|two) ?weeks?\b/.test(o) && !/more than|over|after|\+/.test(o));
      if (i < 0) i = O.findIndex((o) => /^2$/.test(o.trim()));
      if (i < 0) i = O.findIndex((o) => /^within (one|1|a) month|^(less than|under|up to) (a|one|1) month|^0 ?[-–]? ?30 days|^within 30 days|^15 days$/.test(o));
      if (i >= 0) return pick(i);
    }
    if (!opts0.length && /^when (is your (best|earliest)|can you|could you|would you be able to|are you able to) .{0,25}start|^when is the earliest (date )?(you|that you) (would|could|can) (want to |like to |be able to )?(start|begin|join)|(date|when).{0,30}(available|able) to (onboard|join|begin|commence)/.test(ql) && P.startDate) return { key: 'startDate', value: P.startDate };
    if (yn && /(start|begin|join).{0,20}within (\d+|one|two|three|four|six) (weeks?|days?)/.test(ql)) {
      const m = ql.match(/within (\d+|one|two|three|four|six) (weeks?|days?)/); const n = { one: 1, two: 2, three: 3, four: 4, six: 6 }[m[1]] || +m[1]; const days = /week/.test(m[2]) ? n * 7 : n;
      if (days >= 14 && /two weeks|2 weeks/i.test(P.startDate || '')) return pick(yesI);
      return null;
    }

    // salary as choices: the bracket holding your number
    if (opts0.length >= 3 && /salary|compensation|pay|target/.test(ql) && P.salary && !jobForeign() && !/monthly|per month|hourly|per hour|\b(eur|gbp|inr|cad|aud|lpa)\b|£|€/.test(ql + ' ' + O.join(' '))) {
      const v = +String(P.salary).replace(/[^\d]/g, '');
      const toN = (s) => { s = String(s).replace(/,/g, ''); const k = /k/i.test(s); const n = parseFloat(s); return k ? n * 1000 : n; };
      const rng = O.map((o) => { const m = o.replace(/\s/g, ' ').match(/\$?\s?([\d.,]+\s?k?)\s*(?:-|–|to)\s*\$?\s?([\d.,]+\s?k?)/i); if (!m) return null; let a = toN(m[1]), b = toN(m[2]); if (a < 1000 && b < 1000) { a *= 1000; b *= 1000; } return [a, b]; });
      let i = rng.findIndex((r) => r && v >= r[0] && v < r[1]);
      if (i < 0) i = rng.findIndex((r) => r && v >= r[0] && v <= r[1]);
      if (i >= 0) return pick(i);
      let best = -1, bv = -1;
      O.forEach((o, k) => { const m = o.match(/\$?([\d,.]+)\s?(k)?\s?\+/i); if (!m) return; let n = toN(m[1] + (m[2] || '')); if (n < 1000) n *= 1000; if (n <= v && n > bv) { bv = n; best = k; } });
      if (best >= 0) return pick(best);
    }
    if (/phonetic|pronunciation|pronounce/.test(ql)) return null;
    if (/(posted|stated|listed|provided|this) (salary|pay|compensation|base salary)? ?(range|band)|range (provided|listed|posted)|\$[\d,]+ ?(-|–|to) ?\$[\d,]+/.test(ql) && /(align|match|fit|meet|work for|comfortable|acceptable)/.test(ql)) return null;
    if (/lowest .{0,30}(accept|consider)|least you would accept|minimum.{0,20}(salary|compensation|pay).{0,20}accept/.test(ql)) return null;

    // work authorization asked plainly about the US
    if (yn && /authori[sz]ed\b.{0,60}\bto work\b/.test(ql) && /(united states|\bu\.?s\.?a?\b|america)/.test(ql) && !/without|sponsor|clearance|citizen/.test(ql)) return pick(F.auth ? yesI : noI);
    if (yn && /(authori[sz]ed|right|eligible|permitted)\b.{0,40}\b(work|employment)\b.{0,30}(united states|\bu\.?s\.?a?\b|america)/.test(ql) && /without (any )?(limitation|restriction)|unrestricted|without (any |the )?(need for |requiring |needing )?(employer |company |visa |immigration )?sponsor/.test(ql) && !jobForeign()) return pick(F.auth && !F.sponsor ? yesI : noI);
    if (yn && (/(working rights|right to work|authori[sz]ed|eligible|legal(ly)? (able|permitted))\b.{0,60}\b(and|but) (do not|don't|will not|won't) (re)?quire\b.{0,40}sponsor/.test(ql) || /(^|[.?!] )(are you|do you)\b.{0,30}\b(authori[sz]ed|unrestricted authori[sz]ation|eligible|legal right|right)\b.{0,25}to work\b.{0,90}\bwithout (needing|requiring|the need for|need for|any|requiring any)?\b.{0,40}(sponsor|visa support)/.test(ql)) && !jobForeign()) return pick(F.auth && !F.sponsor ? yesI : noI);
    if (yn && /unrestricted right to (accept employment|work)/.test(ql) && /(united states|\bu\.?s\.?a?\b)/.test(ql)) return pick(F.auth && !F.sponsor ? yesI : noI);
    if (yn && /(authori[sz]ed|eligible) (for employment|to work) in (the )?(us|u\.s\.|usa|united states|canada) (and|or|and\/or) (the )?(canada|us|u\.s\.|usa|united states)/.test(ql) && F.auth && usP) return pick(yesI);
    if (yn && /(identity|identification) and (legal )?(right|eligibility|authori[sz]ation) to work|documentation .{0,40}(right|eligib|authori[sz]).{0,10} to work|proof of (your )?(legal )?(right|eligibility|authori[sz]ation) to work/.test(ql) && F.auth && !jobForeign()) return pick(yesI);
    if (yn && /will you (be )?(working|work|live|living|reside|residing|located|based) (from )?(within |in )(the )?(u\.?s\.?a?|united states)\b/.test(ql) && usP) return pick(yesI);
    if (!opts0.length && /^where are you (legally )?authori[sz]ed to work/.test(ql) && F.auth && usP) return { key: 'country', value: 'United States' };
    if (opts0.length >= 2 && /^(employment|work|immigration|visa|citizenship)( authori[sz]ation)? status$|^work authori[sz]ation$/.test(ql) && !jobForeign() && F.auth && !F.sponsor) { const i = O.findIndex((o) => /^i('| a)?m (legally )?authori[sz]ed to work in the (united states|us|u\.s\.)\.?$|^authori[sz]ed to work in the (united states|us)\.?$/.test(o)); if (i >= 0) return pick(i); }
    if (!opts0.length && /^what is your (current )?(work|employment) authori[sz]ation( status)?$|^(work|employment) authori[sz]ation status$|^please (specify|state|indicate|describe) your (current )?(u\.?s\.? )?(work|employment) authori[sz]ation( status)?$/.test(ql) && !jobForeign() && F.auth && !F.sponsor) return { key: 'workAuthText', value: 'Authorized to work in the US; I do not require sponsorship' };
    if (opts0.length >= 2 && /countr(y|ies)\)? (where|in which) you (have|hold|are) (work authori|authori[sz]ed|the right)|(which|what) countr(y|ies).{0,40}(authori[sz]ed|eligible|right) to work/.test(ql) && F.auth && usP) { const i = O.findIndex((o) => /^united states|^usa\b|\(usa\)|^us$/.test(o)); if (i >= 0) return pick(i); }
    if (opts0.length >= 2 && /right to work|eligib|authori[sz]|visa/.test(ql) && !jobForeign() && F.auth && !F.sponsor && O.every((o) => o.length > 12)) { const i = O.findIndex((o) => (/^i have the right to work|^i am (legally )?(authori[sz]ed|eligible)|already has permanent|^no\.? already|do not require|don't require|will not require/.test(o)) && !/but (i )?will|in the future,? (i )?will|temporary/.test(o)); if (i >= 0) return pick(i); }
    if (!opts0.length && /notice period|when (can|could) you start|how soon/.test(ql) && !/negotiable/.test(ql) && P.startDate) return { key: 'startDate', value: P.startDate };
    if (!opts0.length && /^(what is your |where are you |please (provide|state|share|indicate) (your )?)?(current )?(location|city and state|city,? state)( of residence)?\.?$/.test(ql) && P.city) return { key: 'location', value: [P.city, st].filter(Boolean).join(', ') };

    // commute / near an office
    if (yn && /(reliably |daily )?commut\w*|located near|live near|close to (one of )?(our|a)/.test(ql) && !/willing|relocat|or able to/.test(ql.replace(/(without|no|not include|does not include) (any )?relocation (assistance|support|package|benefits?)/g, '')) && !jobForeign()) {
      const txt = ql + ' ' + Ll;
      if (NEAR_NYC.test(txt) && F.metro) return pick(yesI);
      if (!NEAR_NYC.test(txt) && F.metro && /, ?[a-z]{2}\b|texas|california|arizona|florida|colorado|washington|georgia|illinois|ohio|nevada|utah|oregon|massachusetts|maryland|virginia|carolina|tennessee|minnesota|michigan|missouri|palm springs|san diego|los angeles|san francisco|seattle|austin|denver|phoenix|chicago|boston|atlanta|dallas|houston|miami|nashville|philadelphia|pittsburgh|portland/.test(txt) && !/remote|;|\|/.test(Ll)) return pick(noI);
    }
    { const m = yn && !/\bnot (currently )?(based|located|living|reside)/.test(ql) && ql.match(/(reside|live|located|based) in (the )?([a-z ,.]{3,40}?) (area|metro|metropolitan area|region)\b/); if (m && F.metro && NEAR_NYC.test(m[3])) return pick(yesI); }
    if (yn && /(nyc|new york)( city)? (metro|area|tri.?state|region)|tri.?state (area|region)/.test(ql) && /(based|located|live|reside|local)/.test(ql) && !/\bnot (currently )?(based|located|living|local|reside)|^if you/.test(ql) && F.metro) return pick(yesI);
    if (yn && /(office|onsite|on.site|in.person|hybrid|days (a|per) week)/.test(ql) && /(able|willing|comfortable|commit|can you|work for you|open to|comply|confirm (that )?you (can|will|are able))/.test(ql) && !/relocat/.test(ql.replace(/without (requiring |needing )?relocation/g, ''))) {
      const txt = ql + ' ' + Ll;
      if (NEAR_NYC.test(txt) && F.metro && !/remote/.test(Ll.replace(/new york/g, ''))) return pick(yesI);
    }
    if (!opts0.length && /(requires?|working) (working )?(from|in) our .{0,40}office .{0,40}(days|times) (per|a) week/.test(ql) && /(would|are|can|will) you\b|work for you|okay|ok with/.test(ql) && NEAR_NYC.test(ql + ' ' + Ll) && F.metro) return { key: 'fact', value: 'Yes' };

    // accommodations
    if (yn && /(would you like to|do you need to|do you|will you) (request|require|need)( an?| any)? (reasonable )?(adjustments? or )?accommodations?|reasonable (adjustments|accommodations?) (to|during|for)/.test(ql) && /^no/i.test(P.disability || '') && !/essential functions|covid|vaccin|medical or religious|religious/.test(ql)) return pick(noI);

    // living / working in the US
    if (yn && /\b(reside|live|located|based|work)\b.{0,25}\b(in|from|within)\b (the )?(u\.?s\.?a?|united states|continental (u\.?s|united states))\b/.test(ql) && !/outside|other than|sponsor|visa|authori[sz]|eligib|permit|citizen|clearance|government/.test(ql) && !jobForeign() && usP) return pick(yesI);
    if (yesI >= 0 && /(working|work|reside|located|based|live) (from )?within the (continental |contiguous )?(united states|u\.?s\.?a?)\b/.test(ql) && /(able to|comply|can you|will you|are you able)/.test(ql) && !/sponsor|visa|authori|permit|eligib|citizen/.test(ql) && !jobForeign() && usP) return pick(yesI);
    if (yn && usP && /(live|work|reside|based)\b.{0,15}\b(in|within) the (contiguous|continental) (u\.?s|united states)/.test(ql) && !/sponsor|visa|authori/.test(ql)) return pick(yesI);
    if (yn && usP && /^are you (currently )?(based|located|living|residing) outside (of )?(the )?(u\.?s\.?a?|united states)/.test(ql)) return pick(noI);
    if (yn && usP && /^(are you|do you) (currently )?(based|located|live|living|reside|residing) in ([a-z ]{3,25})$/.test(ql)) {
      const place = ql.match(/in ([a-z ]{3,25})$/)[1].trim();
      if (COUNTRY_RE.test(place) || CITY_FOREIGN.test(place) || /latin america|europe|asia|africa|the eu\b/.test(place)) return pick(noI);
    }
    if (yn) { const m = !/relocat|commut|willing/.test(ql) && ql.match(/^do you (currently )?(live|reside) in ([a-z .'-]{3,30}?)(,| or | and |$)/); if (m) { const place = m[3].trim(); if (Ll.startsWith(place) && !F.city.startsWith(place)) return pick(noI); } }

    // country / region choices
    if (opts0.length > 3 && /(located|reside|live|based) in/.test(ql) && /countr/.test(ql) && usP && F.auth && !F.sponsor) { const i = O.findIndex((o) => /^(united states( of america)?|usa|us)$/.test(o)); if (i >= 0) return pick(i); }
    if (opts0.length >= 2 && usP && /(based|reside|live|located|working)\b.{0,30}(in )?(one of )?the following countries|countr(y|ies) .{0,20}(whilst|while) working/.test(ql) && !O.some((o) => /united states|\busa?\b/.test(o))) { const i = O.findIndex((o) => /^none of the (below|above)|^none$|^other/.test(o)); if (i >= 0) return pick(i); }
    if (opts0.length >= 2 && usP && /(where|which country) (do|will) you (plan to |currently )?(reside|live|be based)/.test(ql)) { const i = O.findIndex((o) => /^(united states( of america)?|usa|us)$/.test(o)); if (i >= 0) return pick(i); }
    if (opts0.length >= 3 && /(what|which) (country|region|continent)/.test(ql) && usP && O.some((o) => /^north america/.test(o)) && !O.some((o) => /^(united states|usa|us)$/.test(o))) return pick(O.findIndex((o) => /^north america/.test(o)));
    if (opts0.length >= 2 && /region|continent/.test(ql) && usP) { const i = O.findIndex((o) => /^(amer|americas|north america|na \(north america\)|na\b)/.test(o)); if (i >= 0) return pick(i); }
    if (opts0.length >= 2 && !yn && /located (in|within \d+ ?(miles|mi|km) of) (any of )?(these|the following)|(cities|locations|offices) (are you|do you) (located|live|reside) (within|near|in)/.test(ql) && !O.some((o) => o.includes(F.city) || NEAR_NYC.test(o) || (F.stateName && o.includes(F.stateName)))) { const i = O.findIndex((o) => /^no\b|not located|none of/.test(o)); if (i >= 0) return pick(i); }
    if (opts0.length >= 2 && /which (of our )?(offices?|locations?|hubs?).{0,40}(live|within|near|commut)/.test(ql) && F.metro) { const ny = O.findIndex((o) => /new york|nyc|jersey/.test(o)); const na = O.findIndex((o) => /^(n\/a|none|not applicable|neither)/.test(o)); if (ny >= 0) return pick(ny); if (na >= 0) return pick(na); }
    if (opts0.length > 2 && /(based|located) (at|in) our .{0,30}office|which (of these )?is true for you|which best describes your (location|ability)/.test(ql) && NEAR_NYC.test(Ll) && F.metro) { const i = O.findIndex((o) => /commut\w* distance|within commut|commutable/.test(o) && !/not|outside/.test(o)); if (i >= 0) return pick(i); }

    // relocation
    if (opts0.length >= 2 && /^if you are not (currently )?(based|located|living) in (the )?([a-z .,]{3,30}?)( metro| area|,)/.test(ql) && F.metro) { const m = ql.match(/not (currently )?(based|located|living) in (the )?([a-z .,]{3,30}?)( metro| area|,)/); if (m && NEAR_NYC.test(m[4])) { const i = O.findIndex((o) => /^(n\/a|not applicable)/.test(o)); if (i >= 0) return pick(i); } }
    if (opts0.length >= 2 && /^are you (currently )?(located|based|living) in/.test(ql) && !NEAR_NYC.test(ql) && /^y/i.test(P.relocate || '') && !jobForeign() && F.metro) { const i = O.findIndex((o) => /^no,? but (i am |i'm )?(willing|open|happy) to relocate/.test(o)); if (i >= 0) return pick(i); }
    if (yn && /willing to relocate/.test(ql) && !/^are you currently|confirm that i am|i am located/.test(ql) && !jobForeign() && /^(yes|no)/i.test(P.relocate || '')) return pick(/^y/i.test(P.relocate) ? yesI : noI);
    if (yn && /(located|live|reside|based)\b.{0,60}\bor (are you |be )?(able|willing|open) to relocate/.test(ql) && !/ties|connection|family/.test(ql) && !jobForeign() && (NEAR_NYC.test(Ll) || /^y/i.test(P.relocate || ''))) return pick(yesI);
    if (opts0.length > 2 && /open to relocat|willing to relocate/.test(ql) && /^y/i.test(P.relocate || '') && !jobForeign()) { const i = O.findIndex((o) => /^yes,? (anywhere|i am open to relocating anywhere)/.test(o)); if (i >= 0) return pick(i); }
    if (opts0.length > 2 && /ability to (work|commute)|work from or travel|commut|or (are you )?(willing|open) to relocate|relocat/.test(ql) && /^y/i.test(P.relocate || '') && !jobForeign() && !NEAR_NYC.test(Ll)) {
      const i = O.findIndex((o) => /^i am willing to relocate|^(yes,? )?i('m| am| would be)? (willing|open|happy|looking) to relocate|^yes,? i.{0,4}(am )?(looking|willing|open) to relocate|^i would be willing to relocate/.test(o) && !/not willing/.test(o));
      if (i >= 0) return pick(i);
    }

    // time zones / regions of the US
    if (yn && /(west coast|pacific|mountain (region|time)|central time|midwest)/.test(ql) && /(located|based|live|reside)/.test(ql) && EASTERN.includes(st) && !/east/.test(ql)) return pick(noI);
    if (opts0.length >= 3 && /time ?zone/.test(ql) && !/overlap|other than|outside/.test(ql) && EASTERN.includes(st)) { const i = ET_PICK(O); if (i >= 0) return pick(i); }
    if (!opts0.length && /^(your |current |preferred )?time ?zone$/.test(ql) && EASTERN.includes(st)) return { key: 'timezone', value: 'Eastern Time (ET)' };
    if (yn && /(eastern|\best\b|\bet\b|utc ?[-−–] ?[45]|gmt ?[-−–] ?[45]|us time ?zones?|u\.s\. (business )?hours)/.test(ql) && /(work|available|overlap|during|hours)/.test(ql) && EASTERN.includes(st) && !/pacific|\bpt\b|\bpst\b|night|overnight|weekend|holiday|graveyard|shift schedule/.test(ql)) return pick(yesI);

    // age, veterans, misc
    if (yn && /\b(1[4-8])\s*(years?|yrs?)?( of age)?( or older| or over|\+)|(at least|over|older than) (1[4-8])\b/.test(ql) && !/\b(19|2\d)\b/.test(ql) && /^y/i.test(P.over18 || 'Yes')) return pick(yesI);
    if (!opts0.length && /at least (1[4-8]) years/.test(ql) && /do you meet|are you/.test(ql) && /^y/i.test(P.over18 || 'Yes')) return { key: 'fact', value: 'Yes' };
    if (/(minimum age|age requirement)/.test(ql) && /^y/i.test(P.over18 || 'Yes')) { if (yn) return pick(yesI); if (!opts0.length && /^do you meet/.test(ql)) return { key: 'fact', value: 'Yes' }; }
    if (yn && /^(are you|have you (ever )?been|did you serve).{0,20}(veteran|reservist|served in the (u\.?s\.? )?(military|armed forces))/.test(ql) && !/spouse|partner|government/.test(ql) && /not/i.test(P.veteran || '')) return pick(noI);
    if (yn && /immigration (assistance|support|help)|visa (assistance|support)/.test(ql) && !/without/.test(ql) && !jobForeign()) return pick(F.sponsor ? yesI : noI);
    if (yn && /^(work|employment) (eligibility|authori[sz]ation|status)$/.test(ql) && !jobForeign()) return pick(F.auth && !F.sponsor ? yesI : -1);
    if (yn && /linked ?in/.test(ql) && /^do you have/.test(ql) && P.linkedin) return pick(yesI);

    // disability lists / choices
    if (opts0.length > 3 && /disabilit|condition/.test(ql) && !/experience|worked with|supported|cared for/.test(ql) && /^no|do not/i.test(P.disability || '') && O.filter((o) => /injury|autism|blind|deaf|hearing|vision|mobility|chronic|psychological|learning|adhd|attention deficit/.test(o)).length >= 3) { const i = O.findIndex((o) => /^(none|no disabilit|i do not|i don't|not applicable|n\/a)/.test(o)); return i >= 0 ? pick(i) : null; }
    if (opts0.length && /disabilit/.test(ql) && /^no|do not/i.test(P.disability || '')) { const i = O.findIndex((o) => /^(i )?(have not|do not have|don't have|am not)( lived with| living with)? (a )?disabilit|^not living with|^no,? i (do not|don't) have a disab/.test(o)); if (i >= 0) return pick(i); }

    // veteran status as choices: the one that says you are not one
    if (opts0.length >= 2 && /veteran|military (service|status)|armed forces|served in the (u\.?s\.? )?(military|armed)|active duty|reservist/.test(ql) && !/spouse|partner|family|dependent|housing|resident at|familiarity|community/.test(ql) && /not|^no/i.test(P.veteran || '')) {
      const i = O.findIndex((o) => /^(no\b|i am not\b|i'm not\b|not a (protected )?veteran|never served|i do not identify|i don't identify|none of the above|no military|no,? i (am not|do not|have not))/.test(o) && !/prefer|decline|wish|not to (answer|disclose|self)/.test(o));
      if (i >= 0) return pick(i);
    }
    if (opts0.length >= 2 && /disabilit|chronic condition|long.term (health )?condition|impairment/.test(ql) && !/experience|worked with|supported|cared for|accommodat|adjustment|essential functions/.test(ql) && /^no|do not/i.test(P.disability || '')) {
      const i = O.findIndex((o) => /^(no\b|i (do not|don't) have|no,? i (do not|don't)|i have not|not disabled)/.test(o) && !/prefer|decline|wish|not to (answer|disclose)/.test(o));
      if (i >= 0) return pick(i);
    }
    // English level
    if (opts0.length > 2 && /english/.test(ql) && /proficien|level|fluen|knowledge|skills|rate/.test(ql) && !O.some((o) => /^(yes|no)$/.test(o))) { const O0 = O;
      const lv = englishLevel(P); const OO = O0.map((o) => o.replace(/^[a-h][.)]\s+/, ''));
      if (/native|mother/.test(lv)) { const i = OO.findIndex((o) => /native|mother tongue|bilingual/.test(o)); if (i >= 0) return pick(i); }
      else if (/fluent|advanced|proficient|full/.test(lv)) { let i = OO.findIndex((o) => /^fluent/.test(o)); if (i < 0) i = OO.findIndex((o) => /^(advanced|full professional|professional|proficient|c2|c1)/.test(o) && !/native|mother|limited|elementary/.test(o)); if (i >= 0) return pick(i); }
      if (lv && OO.every((o) => o.length <= 30)) return null;
    }
    if (yn && /(fluent|proficient) in (written and spoken |both written and spoken )?english|english .{0,20}(fluent|fluently)|speak .{0,15}english|english (at a )?(minimum )?(b2|c1|business|professional)/.test(ql) && !LANGS.test(ql) && /fluent|native|advanced|proficient/.test(englishLevel(P))) return pick(yesI);

    // a state named in a yes/no question
    if (yn) { const m = q.match(/^do you (currently )?(reside|live) in (?:the state of )?([A-Z]{2}|[A-Z][a-z]+(?: [A-Z][a-z]+)?)\s*\??\s*$/); if (m) { const v = m[3]; const code = v.length === 2 ? v : Object.keys(STATES).find((k) => STATES[k] === low(v)); if (code && STATES[code]) return pick(code === st ? yesI : noI); } }
    // pronouns as choices
    if (opts0.length >= 2 && O.some((o) => /^he ?\/ ?him/.test(o)) && O.some((o) => /^she ?\/ ?her/.test(o)) && P.pronouns) { const i = O.findIndex((o) => low(o).replace(/\s/g, '').startsWith(low(P.pronouns).replace(/\s/g, '').slice(0, 6))); if (i >= 0) return pick(i); }
    // text boxes: a few more plain facts
    if (!opts0.length && (/^current city$/.test(ql) || /\(city\)$/.test(ql)) && P.city) return { key: 'city', value: P.city };
    if (!opts0.length && /\(city,? state\)$|\(city ?\/ ?state\)$/.test(ql) && /(where|location|reside|residing|based|live)/.test(ql) && P.city) return { key: 'location', value: P.city + ', ' + st };
    if (!opts0.length && /^please (provide|enter|share) the date you (can|could) start|^(what is )?your (earliest )?(available )?start date$|^available start date$|^date available( to start)?$/.test(ql) && P.startDate) return { key: 'startDate', value: P.startDate };
    if (!opts0.length && /^(please )?(provide|enter|share|list) your (full |complete |current )?(home |residential |mailing )?address( below)?\.?$/.test(ql) && P.city && hasStreet(P)) return { key: 'address', value: fullAddress(P) };
    if (!opts0.length && /(do you speak|can you speak|speak) any other languages?/.test(ql) && (P.languages || []).length >= 2) { const o = P.languages.filter((l) => !/english/i.test(l.name || l)); return o.length ? { key: 'languages', value: o.map((l) => l.name || l).join(', ') } : null; }
    if (!opts0.length && /(which|what) languages? (do you speak|are you fluent)|welche sprache/.test(ql) && (P.languages || []).length) return { key: 'languages', value: P.languages.map((l) => l.name || l).join(', ') };
    if (!opts0.length && /^(wie hast du|wie haben sie|comment avez-vous|c[oó]mo te enteraste|como voc[eê] soube)/.test(ql) && P.hearAbout) return { key: 'hearAbout', value: P.hearAbout };
    if (!opts0.length && /\(city, state(\/province)?,? (and )?country\)|city, state(\/province)?,? and country/.test(ql) && P.city) return { key: 'location', value: [P.city, st, P.country || 'United States'].join(', ') };
    if (yn && usP && STATES[st]) { const m = ql.match(/(located|reside|live|living|based|work) in an? (u\.?s\.? )?state other than (.{3,120}?)(?: when| at | during|$)/); if (m) { const L = m[3]; const mine = L.includes(F.stateName) || new RegExp('\\b' + st.toLowerCase() + '\\b').test(L); return pick(mine ? noI : yesI); } }
    if (!opts0.length && /which state do you (live|reside)/.test(ql) && STATES[st]) return { key: 'state', value: titleCase(STATES[st]) };
    if (!opts0.length && /^(have|were) you (ever )?(been )?(employed|worked) (by|for|at)\b/.test(ql) && /if (so|yes),? (which|please)/.test(ql) && !/customer|client|partner|vendor|government|refer|related/.test(ql)) return { key: 'fact', value: 'No' };
    // local to / located in a named place
    if (yn && /^are you (currently )?local to ([a-z .,'-]{3,40})/.test(ql)) { const place = ql.match(/local to ([a-z .,'-]{3,40})/)[1]; if (!NEAR_NYC.test(place) && F.metro) return pick(noI); if (NEAR_NYC.test(place) && F.metro) return pick(yesI); }
    if (yn && usP && /^(are you|do you) (currently )?(based|located|live|living|reside|residing) in (latin america|latam|europe|asia|africa|the eu|emea|apac|canada|mexico)\b/.test(ql)) return pick(noI);
    // hubs / offices you're based out of
    if (opts0.length >= 2 && opts0.length <= 12 && /(based out of|based in|located in|closest to|nearest|which (hub|office|location))/.test(ql) && F.metro && !/willing|relocat|prefer|interested/.test(ql)) { const i = O.findIndex((o) => /new york|\bnyc\b|tri.?state/.test(o) && !/upstate|not /.test(o)); if (i >= 0) return pick(i); }
    if (yn && usP && !/relocat|if not/.test(ql) && /^are you (physically |currently |locally )?(based|located|living|residing|situated) in ([a-z ,]+?)( or ([a-z ]+))?( \(required\))?$/.test(ql)) { const m = ql.match(/in ([a-z ,]+?)(?: or ([a-z ]+))?( \(required\))?$/); const places = [m[1], m[2]].filter(Boolean).map((x) => x.trim()); if (places.length && places.every((pl) => COUNTRY_RE.test(pl) || CITY_FOREIGN.test(pl))) return pick(noI); }
    if (yn && /(legally )?(eligible|authori[sz]ed) to (begin|start) (employment|work)/.test(ql) && F.auth && !F.sponsor && !jobForeign()) return pick(yesI);
    if (!opts0.length && /^what is your (eligibility|authori[sz]ation) to work (permanently )?in the (us|u\.s\.|united states)/.test(ql) && F.auth && !F.sponsor) return { key: 'workAuthText', value: 'Authorized to work in the US; I do not require sponsorship' };
    if (opts0.length >= 2 && opts0.length <= 15 && /^(preferred|which|what)\b.{0,25}office( location)?\b/.test(ql) && F.metro) { const i = O.findIndex((o) => /new york|\bnyc\b|manhattan/.test(o)); if (i >= 0) return pick(i); }
    if (yn && /^are you (legally )?(authori[sz]ed|able|allowed|permitted) to travel to the (united states|us|u\.s\.)\??$/.test(ql) && usP && F.auth) return pick(yesI);
    if (opts0.length >= 2 && /live outside (of )?the (united states|us|u\.s\.)/.test(ql) && usP) { const i = O.findIndex((o) => /inside|within|^no\b|in the (united states|us|u\.s\.)/.test(o) && !/outside/.test(o)); if (i >= 0) return pick(i); }
    if (opts0.length >= 2 && opts0.length <= 5 && /work location|which of the following applies|location preference/.test(ql) && O.some((o) => /already (located|based|live)/.test(o)) && /^y/i.test(P.relocate || '')) { const L = low(O.find((o) => /already (located|based|live)/.test(o))); if (!NEAR_NYC.test(L) && !/new jersey|\bnj\b/.test(L)) { const i = O.findIndex((o) => /willing to relocate/.test(o) && !/not willing|only/.test(o)); if (i >= 0) return pick(i); } }
    if (opts0.length >= 3 && /\byear\b/.test(ql) && /degree|graduat|diploma/.test(ql) && /conferred|completed|earned|graduat|received|awarded/.test(ql) && !/expected|anticipated|will you|high school/.test(ql)) { const y = String(P.lastSchoolYear || P.gradYear || ''); if (y) { let i = O.findIndex((o) => o === y); if (i < 0 && +y < 2021) i = O.findIndex((o) => new RegExp('^' + '(2020|19\\d\\d)').test(o) && /earlier|before|prior/.test(o)); if (i >= 0) return pick(i); } }
    if (opts0.length >= 2 && /^where are you (currently )?(located|based)/.test(ql) && O.some((o) => /nyc|new york/.test(o)) && F.metro) { const i = O.findIndex((o) => /^(i am |i'm )?(currently )?(located|based|living) in the (nyc|new york)/.test(o) && !/\bnot\b/.test(o)); if (i >= 0) return pick(i); }
    if (yn && /^are you (currently )?an? (united states|u\.?s\.?a?) resident\??$/.test(ql) && usP) return pick(yesI);
    if (/year of (school|study|college|university)|(class|academic) (standing|year)|what year are you (currently )?in|(sophomore|junior|senior|freshman)/.test(ql) && !opts0.length) return null;
    if (!opts0.length && /\(city,? (and )?country\)|city,? country\)?\??$|city and country/.test(ql) && !/state/.test(ql) && P.city) return { key: 'city', value: P.city + ', ' + (P.country || 'United States') };
    if (opts0.length >= 2 && opts0.length <= 8 && /(onsite|on-site|in.office|in office|in.person).{0,40}(one of our|our) .{0,20}offices?|which (of our )?offices?/.test(ql) && F.metro && !jobForeign()) { const i = O.findIndex((o) => /^(nyc|new york)/.test(o)); if (i >= 0) return pick(i); }
    if (opts0.length >= 3 && /(which|select|what|all the) languages?\b.{0,40}(speak|comfortable|fluent|proficien|writ)/.test(ql) && !/interpret|translat|medical|teach|tutor|support|customer|program|coding|code\b/.test(ql)) { const have = (P.languages || []).map((l) => low(l.name || l)); const idx = O.map((o, i) => (have.some((h) => h && o === h) ? i : -1)).filter((i) => i >= 0); if (idx.length) return { key: 'fact', value: idx.length > 1 ? idx.map((i) => opts0[i]) : opts0[idx[0]] }; }
    if (opts0.length >= 3 && usP && /^if you (currently )?(reside|live|are based|are located)\b/.test(ql) && (COUNTRY_RE.test(ql) || CITY_FOREIGN.test(ql) || /\b(uk|eu|emea|europe|ireland|canada)\b/.test(ql))) { const i = O.findIndex((o) => /not applicable|^n\/?a\b|do not (reside|live)|don'?t (reside|live)/.test(o)); if (i >= 0) return pick(i); }
    if (yn && usP && F.auth && /(eligible|authori[sz]ed|legal(ly)? (allowed|permitted|able)|right) to work in (your|the) (current )?country (of|where you) (residence|reside|live|currently live)/.test(ql)) return pick(yesI);
    if (!opts0.length && /(willing|open) to (commute and\/or relocate|relocate and\/or commute|commute or relocate|relocate or commute)/.test(ql) && /^y/i.test(P.relocate || '')) return { key: 'relocate', value: 'Yes' };
    if (opts0.length >= 2 && usP && /^where (are you|do you) (currently )?(based|located|live|reside)\b|^(what|which) country (are you|do you) (currently )?(based|located|live|reside)/.test(ql) && !O.some((o) => /nyc|new york|metro|commut|relocat/.test(o))) { const i = O.findIndex((o) => /^(united states( of america)?|usa|us|u\.s\.)( \((us|usa)\))?$/.test(o)); if (i >= 0) return pick(i); }
    if (opts0.length >= 20 && usP && /^(home |mailing |current |residential )?address$|^(country|location)( of residence)?$|country (of|where you) (reside|live|residence)|where (do you|are you) (currently )?(live|reside|located|based)/.test(ql) && O.filter((o) => COUNTRY_RE.test(o)).length >= 8) { const i = O.findIndex((o) => /^(united states( of america)?|usa|us)$/.test(o)); if (i >= 0) return pick(i); }
    if (!opts0.length && /(country and city|city and country)\b.{0,25}(reside|live|located|based)|^(country|city), (city|country)( of residence)?$/.test(ql) && P.city) return { key: 'city', value: /^country/.test(ql.replace(/^.*?(country|city)/, '$1')) ? (P.country || 'United States') + ', ' + P.city : P.city + ', ' + (P.country || 'United States') };
    if (!opts0.length && /(name of )?your (current )?home city/.test(ql) && P.city) return { key: 'city', value: P.city };
    if (opts0.length >= 6 && O.filter((o) => STATES[o.toUpperCase()]).length >= Math.min(10, opts0.length - 2) && /(state|reside|residence|live|located|based)/.test(ql) && STATES[st]) { let i = O.findIndex((o) => o.toUpperCase() === st); if (i < 0) i = O.findIndex((o) => /^other|not listed/.test(o)); if (i >= 0) return pick(i); }
    // country lists
    if (opts0.length >= 2 && O.some((o) => /^(united states|usa|us)\b/.test(o)) && /^(where are you|where do you|what is your current location|which country|in which country|current location|where are you (currently )?(based|located))/.test(ql) && !/citizen|authori|sponsor|visa/.test(ql) && usP) { const i = O.findIndex((o) => /^(united states( of america)?|usa|us)\b/.test(o)); if (i >= 0) return pick(i); }
    if (!opts0.length && /^(please share|please tell us|let us know|share) where you are (currently )?(located|based)|^from where do you (intend|plan) to work|^where do you (intend|plan) to work from/.test(ql) && P.city) return { key: 'location', value: [P.city, st].filter(Boolean).join(', ') };
    if (opts0.length >= 20 && O.some((o) => /^united states/.test(o)) && /(where are you|where do you|country|located|reside|live|based)/.test(ql) && !/citizen|nationality|birth|passport|authori|sponsor|visa/.test(ql) && usP) { const i = O.findIndex((o) => /^(united states( of america)?|usa|us)$/.test(o)); if (i >= 0) return pick(i); }
    // English as statements: the highest one
    if (opts0.length >= 3 && /english/.test(ql) && O.every((o) => o.length > 20) && /fluent|native|advanced|proficient/.test(englishLevel(P))) {
      const rank = (o) => (/native|mother tongue/.test(o) ? 1 : /wide range|complex|fluent|full professional|without (difficulty|effort|help)|nuance|effortless|any situation/.test(o) ? 3 : /advanced|confident/.test(o) ? 2 : 0);
      let best = -1, bv = 0; O.forEach((o, k) => { const r = rank(o); if (!/do not|don't|not yet|basic|limited|some/.test(o) && r > bv) { bv = r; best = k; } });
      if (best >= 0) return pick(best);
    }

    // websites
    if (!opts0.length && /^would you like to (include|share|add) (a )?link to your (personal )?(website|portfolio)/.test(ql) && (P.portfolio || P.linkedin)) return { key: 'portfolio', value: P.portfolio || P.linkedin };
    if (!opts0.length && /^what would you expect to (be paid|earn|make)|^what pay (would|do) you expect/.test(ql) && P.salary) return { key: 'salary', value: P.salary };
    return undefined;
  };

  // ---------- 5. Choice rules after the meaning layer ----------
  function factPick(t, opts, P, tf) {
    const O = opts.map(low);
    const F = facts(P);
    const yesI = O.findIndex((o) => /^yes\b/.test(o)), noI = O.findIndex((o) => /^no\b/.test(o));
    // already graduated / graduating in some year
    if (/graduat/.test(t) && /(2028|2029|2030) or later|expected/.test(t) && P.gradYear && +P.gradYear <= new Date().getFullYear()) { const i = O.findIndex((o) => /already graduated|graduated|alumni|not a student|n\/a/.test(o)); if (i >= 0) return i; }
    // under-18 questions with an N/A option
    if (/under (the age of )?18|younger than 18|minor/.test(t) && /^y/i.test(P.over18 || 'Yes')) { const i = O.findIndex((o) => /^n\/?a\b|not applicable|i am 18|over 18/.test(o)); if (i >= 0) return i; if (noI >= 0 && /^are you under/.test(t)) return noI; }
    // onsite in the NY metro
    if (/(onsite|on.site|in.person|in office|hybrid)/.test(t) && F.metro && NEAR_NYC.test(tf + ' ' + low(pageLoc())) && /(able|willing|comfortable|commit)/.test(t)) { const i = O.findIndex((o) => /^yes/.test(o)); if (i >= 0) return i; }
    if (/linked ?in/.test(t) && /^do you have/.test(t) && P.linkedin && yesI >= 0) return yesI;
    // the authorized-without-sponsorship sentence options
    if (/authori[sz]|sponsor|right to work/.test(t) && !jobForeign() && F.auth && !F.sponsor) {
      const i = O.findIndex((o) => /^i am (legally )?authori[sz]ed to work in the (u\.?s|united states).{0,80}(do not|don't|will not|won't) (now or in the future )?(require|need)|^(yes,? )?i am (legally )?authori[sz]ed to work .{0,60}without (the need for )?sponsorship|^i will not require sponsor|^no,? i (do not|don't|will not) (now or in the future )?(require|need)/.test(o) && !/but (i )?will|temporary/.test(o));
      if (i >= 0) return i;
    }
    // "Job board…" style options for how you heard
    if (/(hear|learn|find|found) (about|of)|how did you (first )?(hear|find|learn|come)/.test(t) && /job ?board/i.test(JSON.stringify(P.hearAbout || ''))) { const i = O.findIndex((o) => /^(online )?job ?boards?|^job (board|posting|site)|^other (online )?job ?boards?|^job board - other|^job posting|^other online job/.test(o) && !/employee|internal|referral/.test(o)); if (i >= 0) return i; }
    return -1;
  }

  // ---------- 6. Putting it together ----------
  let origAnswer = null, origPick = null;
  const innerAnswer = function (q, attrs, P, custom, el) {
    try { window.__jaProfile = P; } catch {}
    // drop "(Answer Yes if…)" style instructions, spell out "eighteen"
    q = String(q).replace(/^\s*(\d{1,2}(\.\d{1,2})*[.)]?|[a-h][.)]|q\d{1,2}[.:)]?)\s+(?=[A-Za-z])/i, '').replace(/^\s*question\s+/i, '').replace(/[\u00a0\u202f\u2009\u2007]/g, ' ').replace(/\((?:[^()]*?)\b(answer|select|choose|check|mark) (yes|no)\b[^()]*\)/gi, ' ').replace(/\beighteen\b/gi, '18').replace(/\s+/g, ' ').trim();
    // conditional lead-ins that still ask a plain question
    q = q.replace(/^\s*(if (you are |you're )?(located|based|residing|living) in the (us|u\.s\.|united states)|if available|if applicable|if offered (the|this) (position|role|job)|if offered employment|if hired|if selected( for (this|the) (role|position))?|since this (position|role) (would be|is) remote)\s*,\s*(?=(what|when|where|please|kindly|share|provide|list|how|in what|in which))/i, '');
    if (P.linkedin && /^\s*if you have an? linked ?in( profile| url| account)?\b/i.test(q) && !(el && el.tagName === 'SELECT')) return { key: 'linkedin', value: P.linkedin };
    const opts0 = el && el.tagName === 'SELECT' ? [...el.options].map((o) => o.text).filter((x) => x && !/^select/i.test(x)) : (el && Array.isArray(el.__lfOpts) ? el.__lfOpts.slice() : []);
    const ql = low(q).replace(/[*:?？："]/g, '').replace(/'(other|yes|no)'/g, '$1').replace(/\s+/g, ' ').trim();
    { const mm = meaning(q, ql, opts0, opts0.map(low), P); if (mm !== undefined) return mm; }
    const O = opts0.map(low);
    const opts = opts0;
    const choose = (re) => { const i = O.findIndex((o) => re.test(o)); return i >= 0 ? { key: 'fact', value: opts0[i] } : null; };
    const st = String(P.state || '').toUpperCase();
    const F = facts(P);
    let t = ql.replace(/\b(if applying|for applicants?|for candidates?) (from|in) (the )?(u\.?s\.?a?|united states)[^,]*,\s*/g, '').replace(/^\s*(u\.?s\.? applicants?( only)?|for u\.?s\.? (roles|positions)( only)?)\s*[-:,]?\s*/, '');
    const tf = t;

    if (/^if other|if you selected other|if other,? please/.test(t)) return null;
    if (/second.?highest|second (degree|education)/.test(t)) return null;
    for (const [re, key] of FOREIGN_FIELDS) if (re.test(t) && !opts.length) return P[key] ? { key, value: P[key] } : null;

    if (opts.length) {
      // gender in other languages
      if (/g[eê]nero|genre|geschlecht|sexo\b/.test(t) && P.gender) { const r = /^m/i.test(P.gender) ? choose(/^(masculino|homme|männlich|mannlich|hombre|masculin|male|man)\b/) : choose(/^(feminino|femme|weiblich|mujer|f[eé]minin|female|woman)\b/); if (r) return r; }
      if (/defici[eê]ncia|\bpcd\b|handicap|discapacidad|behinderung/.test(t) && /^no/i.test(P.disability || '')) { const r = choose(/n[aã]o (sou|possuo|tenho)|^non\b|^no\b|^nein|^ninguna|^aucun/); if (r) return r; }
      if (O.filter((o) => /^(male|female|man|woman)$/.test(o)).length >= 2 && P.gender && !/pronoun|orientation|transgender|interested|prefer to work/.test(t)) { const i = origPick.call(this, opts0, P.gender); if (i >= 0) return { key: 'gender', value: opts0[i] }; }
      // a list of US states: where you live
      if (O.map((o) => o.replace(/^\(us\) /, '')).filter((o) => Object.values(STATES).some((n) => o === n || o.startsWith(n + ' (') || o.startsWith(n + ' -')) || Object.keys(STATES).includes(o.toUpperCase().slice(0, 2)) && o.length <= 3).length >= 20 && /(state|where|located|reside|live|based|residence|work from|work out of|intend to work|plan to work|working\/residing|location)/.test(t) && !/licen|credential|sold|sell|interested in relocating|relocat|plan to move|moving|move out|move to/.test(t) && STATES[st]) {
        const i = O.map((o) => o.replace(/^\(us\) /, '')).findIndex((o) => o === STATES[st] || o === st.toLowerCase() || o.startsWith(STATES[st] + ' (') || o === st.toLowerCase() + ' - ' + STATES[st] || new RegExp('^' + STATES[st] + '\\b').test(o) || new RegExp('\\(' + st.toLowerCase() + '\\)').test(o));
        if (i >= 0) return { key: 'state', value: opts0[i] };
      }
      // state lists in a Yes/No question ("Do you live in one of: CA, NY, NJ …")
      const yesI = O.findIndex((o) => /^yes\b/.test(o)), noI = O.findIndex((o) => /^no\b/.test(o));
      if (st && yesI >= 0 && noI >= 0 && /(located|live|reside|resident|based|work-in|work in|hiring) ?\w*\b.{0,25}\b(in|within|of)\b|states? (one of|below|listed|following)|following (states|locations)/.test(t)) {
        const codes = (q.match(/\b[A-Z]{2}\b/g) || []).filter((c) => STATES[c]);
        const names = Object.values(STATES).filter((n) => t.includes(n));
        if (codes.length + names.length >= 3) return { key: 'fact', value: opts0[codes.includes(st) || names.includes(STATES[st]) ? yesI : noI] };
      }
      if (st && yesI >= 0 && noI >= 0 && /commut\w* distance|within (a )?(reasonable )?commut/.test(t) && !/willing|relocat/.test(t)) {
        const L = pageLoc(); const near = NEAR_NYC.test(L);
        if (near && F.metro) return { key: 'fact', value: opts0[yesI] };
        if (!near && !/remote/i.test(L) && /, [A-Z]{2}\b|, (california|texas|washington|illinois|massachusetts|colorado|georgia|florida)/i.test(L) && !/;|\|/.test(L)) return { key: 'fact', value: opts0[noI] };
      }
      if (st && yesI >= 0 && /overlap|working hours|work hours|during|available/.test(t) && /utc ?[-−–]? ?[45]\b|gmt ?[-−–]? ?[45]\b|eastern|\b(est|edt|et)\b/.test(t) && EASTERN.includes(st)) return { key: 'fact', value: opts0[yesI] };
      if (/preferred language|language of (communication|preference)/.test(t)) { const r = choose(/^english/); if (r) return r; }
      // reasonable accommodations as choices
      if (/^do you (require|need) (any )?(a )?(reasonable )?(workplace )?(adjustments? or )?(accommodations?|adjustments?)/.test(t) && !/mental|medical|health|neuro|physical|essential functions/.test(t) && /^no/i.test(P.disability || '')) { const i = O.findIndex((o) => /^no\b/.test(o)); if (i >= 0) return { key: 'fact', value: opts0[i] }; }
      // standard EEO choice lists
      if (O.filter((o) => /^(white|black|asian|hispanic|american indian|native hawaiian)/.test(o)).length >= 3 && !O.some((o) => /\.com|job|board|search/.test(o)) && !/hear|source|find|learn/.test(tf) && P.race && !/hispanic or latino\?|are you hispanic/.test(t)) { const i = bankPick(opts0, P.race); if (i >= 0) return { key: 'race', value: opts0[i] }; }
      if (O.length <= 4 && O.some((o) => /not hispanic|non.?hispanic/.test(o)) && O.some((o) => /^(yes|hispanic)/.test(o)) && P.hispanic) { const neg = /^n/i.test(P.hispanic); const i = O.findIndex((o) => neg ? /not hispanic|non.?hispanic|^no\b/.test(o) : /^(yes|hispanic)/.test(o)); if (i >= 0) return { key: 'hispanic', value: opts0[i] }; }
      const i = factPick(t, opts, P, tf);
      if (i === -2) return null;
      if (i >= 0) return { key: 'fact', value: opts[i] };
    } else {
      // text boxes
      if (/^preferred (first and last|first & last|full) name/.test(ql)) return P.firstName && P.lastName ? { key: 'fullName', value: P.firstName + ' ' + P.lastName } : null;
      if (/preferred name ?\(include both first/.test(ql) && P.firstName && P.lastName) return { key: 'fullName', value: P.firstName + ' ' + P.lastName };
      if (/^(what is )?(your )?preferred (first )?name|^chosen name$|^what's the name you'd prefer|name you('d)? (prefer|like) (us )?to (use|be called)|preferred name,? other than|^is there any name you prefer/.test(ql) && !/pronoun|first and last/.test(ql)) return P.firstName ? { key: 'preferredName', value: P.preferredName || P.firstName } : null;
      if (/^(please )?(confirm|re-?enter|retype|re-?type|repeat|verify) (your )?e-?mail( address)?$/.test(ql)) return P.email ? { key: 'email', value: P.email } : null;
      if (/^(legal )?(first and last name|full legal name|legal name)\b|^please (provide|confirm|list|enter) your (legal )?(first and last name|full legal name|legal name)|^what is your legal name ?\(first and last\)|^what is your preferred name ?\(first and last\)|^(enter )?full legal name|^what is your (full )?legal name$/.test(ql) && !/middle|employee|while working/.test(ql.replace(/\(first, middle if applicable, and last name\)/, ''))) return P.firstName && P.lastName ? { key: 'fullName', value: P.firstName + ' ' + P.lastName } : null;
      if (/^(name of your (current|most recent)|(current|most recent) employer'?s? name|name of (current|most recent) (employer|company))/.test(t) || /^(current|most recent|current or (most recent|last|previous)|current \(or most recent\)) (company|employer)( name)?$|^(who is|what is) your (current|most recent|current or most recent) (employer|company)|^current company name|^please list your current or most recent employer|^current or last company worked/.test(t)) { const c = P.currentCompany || P.recentCompany; return c ? { key: 'currentCompany', value: c } : null; }
      if (/^(current|most recent|current or (most recent|last|previous)|current \(or most recent\)) (job )?title$|^(what is )?your current (job )?title$|^current or last job title/.test(t)) { const c = P.currentTitle || P.recentTitle; return c ? { key: 'currentTitle', value: c } : null; }
      if (/^(what is your )?current (role|position) and company/.test(t) && (P.currentTitle || P.recentTitle)) return { key: 'employment', value: (P.currentTitle || P.recentTitle) + ', ' + (P.currentCompany || P.recentCompany || '') };
      // languages as a list
      if (/^(what|which) languages? ?(\(s\) ?)?(are you|do you) (fluent|speak|proficient)|^languages? (spoken|you speak)$|(list|share|indicate) (all )?(the )?languages?( ?\(s\))? (that )?(you )?(speak|are fluent)|^what language(\/s| ?\(s\))? other than english|^(language )?proficienc(y|ies)$|^languages?$|^what language\(?s\)? do you speak|languages do you speak with professional proficiency|^which languages do you speak/.test(ql) && (P.languages || []).length) {
        const other = /other than english|besides english|in addition to/.test(ql);
        const list = (P.languages || []).filter((l) => !(other && /english/i.test(l.name || l)));
        if (/proficienc/.test(ql) && !other) return { key: 'languages', value: list.map((l) => (l.name || l) + (l.speaking || l.level ? ' (' + (l.speaking || l.level) + ')' : '')).join(', ') };
        return list.length ? { key: 'languages', value: list.map((l) => l.name || l).join(', ') } : null;
      }
      if (/^if you are bilingual,? please (share|list) the language/.test(ql) && (P.languages || []).length >= 2) return { key: 'languages', value: P.languages.map((l) => l.name || l).join(', ') };
      if (/highest (level of )?(qualification|education|degree)/.test(t) && !/second/.test(t) && P.degree) {
        const d = Array.isArray(P.degree) ? (P.degree[1] || P.degree[0]) : P.degree;
        return { key: 'degree', value: /area|field|focus|major/.test(t) && P.major ? d + ', ' + P.major : d };
      }
      if (/^highest degree earned$/.test(t) && P.degree) { const d = Array.isArray(P.degree) ? P.degree[0] : P.degree; return { key: 'degree', value: d }; }
      if (/^(what is )?(is\/was )?your (major|concentration|field of study)|^(what is|was) your major/.test(t) && P.major) return { key: 'major', value: P.major };
      if (/^(what is )?your (current )?(cumulative |overall )?gpa$|^(current )?(cumulative )?gpa$/.test(t) && P.gpa) return { key: 'gpa', value: String(P.gpa) };
      if (/^(what|which) (city and state|city,? state) (are you|do you) (currently )?(located|live|based|reside)|^(please )?(confirm|provide|indicate|list|enter|share|state) (your )?(current )?(full )?(home )?city,? (and |& )?state|^in (which|what) city and state do you|^(what is your )?current location \(city,? state\)|^location \(city,? state\)$|^where are you (currently )?(located|based)( out of)?( \(city,? state( format)?\))?$|^where do you currently (live|reside)( \(city,? state\))?$|current location( of residence)?$|city,? state you currently (live|reside)|^(what is your )?current,? physical location$|^where are you based$|^city and state$|^location \(city ?\/ ?state\)$|^please specify your current u\.?s\.? location city state$|^can you please confirm your working location city and state$|^where are you currently based please include your city and state|^please indicate the city and state where you currently reside|^please provide the full city and state in which you currently reside|^please provide your home city and state/.test(ql) && P.city) {
        if (/country/.test(ql)) return { key: 'location', value: [P.city, st, P.country || 'United States'].join(', ') };
        return { key: 'location', value: P.city + ', ' + st };
      }
      if (/(city|location),? (state|province)?,? (and )?country|city ?\/ ?country|city and country|\(city, state, country\)|\(country, state, city\)/.test(ql) && P.city && /(where|location|located|based|live|reside|current)/.test(ql)) return { key: 'location', value: [P.city, st, P.country || 'United States'].join(', ') };
      if (/^(what is your )?(level of )?english (level|proficiency)/.test(t)) { const lv = englishLevel(P); if (lv) return { key: 'languages', value: titleCase(lv) }; }
      if (/^city,? state,? (and )?zip/.test(t) && P.city) return { key: 'location', value: P.city + ', ' + st + ' ' + (P.zip || '') };
      if (/^(what|which) (u\.?s\.? )?state (do you|are you) (currently )?(live|reside|located|based)( in)?$|^in which (u\.?s\.? )?state do you (currently )?(live|reside)$|^state of residence$|^(what is your )?current state of (legal )?residence$|^for us residents,? in which state do you currently reside|^in (what|which) (u\.?s\.? )?state do you (currently )?(reside|live)$/.test(t) && STATES[st]) return { key: 'state', value: titleCase(STATES[st]) };
      if (/^(year of passing|passing year)$/.test(t) && P.gradYear) return { key: 'gradYear', value: P.gradYear };
    }

    // things to leave
    const tL = low(q);
    if (GUARDS.some((g) => g.test(t))) return null;
    if (/^\*?(regarding|note|important|instructions?|please note)\b/.test(tL)) return null;
    if (/name/.test(t) && /supervisor|reference|manager|emergency|alias|other name|institution|program|previous employer|recruiter|\breferr/.test(t)) return null;
    if (/applied (for a (job|position|role) )?(with us|here|to the company|at the company)? ?(before|previously)|previously applied|interviewed (with|at)/.test(t)) return null;
    // work authorization for a job in another country is the person's to answer
    if (/authoriz|sponsor|visa|work permit|right to work|legally|entitled to work|eligible to work/.test(tf) && COUNTRY_RE.test(tf) && !/united states|\bus\b|america/.test(tf)) return null;
    if (jobForeign() && /authoriz|authoris|sponsor|visa|work permit|right to work|legally|eligib\w* to work/.test(t) && !/united states|\bus\b|america/.test(t)) return null;
    if (/country where (the|this) (job|role|position)|location where this role|country (to which|for which|where) you('re| are) applying|job posting location/.test(t) && jobForeign()) return null;
    if (!opts.length && (/graduat/.test(t) || /start and end|end date/.test(tf))) return null;
    if (!opts.length && String(q).length > 150 && !/\?/.test(q) && !/please (share|provide|enter|list|include)|\blink\b|\burl\b/.test(tL)) return null;
    if (!opts.length && /middle/.test(t) && !/full (legal )?name/.test(t)) return null;
    if (!opts.length && /(hear|find|learn).{0,30}(url|link)|\burl\b.{0,20}(hear|find)|if different from/.test(tf)) return null;
    if (/employer (location|address|name|phone)|company (location|address)|supervisor|\[\d\]/.test(t)) return null;
    if (!opts.length && /undergraduate|bachelor/.test(t) && /degree|coursework|major/.test(t) && !/bachelor/.test(degreeText(P))) return null;
    if (/salary|compensation|pay|ctc|wage|rate/.test(t) && (/monthly|per month|\bnet\b|\b(eur|ron|gbp|inr|cad|aud|pln|brl|mxn|chf|sek|dkk|nok|czk|huf|lpa|tl)\b|£|€|local currency/.test(tL) || jobForeign())) return null;
    if (!opts.length && /linked ?in/.test(t) && /profile|url|link/.test(t) && !/other than|besides|if (you )?(don't|do not)|connections|recommend/.test(t) && P.linkedin) return { key: 'linkedin', value: P.linkedin };
    if (!opts.length && /^how (did )?you (first )?(hear|find|learn|come across)|^where did you (first )?(hear|find|see|learn)/.test(t) && !/\b(url|link)\b/.test(tf) && P.hearAbout) return { key: 'hearAbout', value: P.hearAbout };
    if (!opts.length && /eligibility|(what is|describe|explain|tell us about|state) (your )?(current )?(work )?(authoriz|status)/.test(t) && /sponsor/.test(t) && !jobForeign() && !COUNTRY_RE.test(tf)) {
      if (F.auth && !F.sponsor) return { key: 'workAuthText', value: 'Authorized to work in the US; I do not require sponsorship' };
      return null;
    }
    for (const [re, canon] of REWRITE) {
      if (!re.test(t)) continue;
      // a question that names a country other than yours is left
      if (/sponsor|authori/.test(canon) && (COUNTRY_RE.test(t) && !/united states|\bus\b|america/.test(t))) return null;
      const a = origAnswer.call(this, canon, attrs, P, custom, el);
      if (a) return a;
      break;
    }
    const a0 = origAnswer.call(this, q, attrs, P, custom, el);
    if (a0) return a0;
    const q2 = String(q).replace(/\((if applicable|optional|required|if any|please specify)\)/ig, '').trim();
    return q2 !== q ? origAnswer.call(this, q2, attrs, P, custom, el) : null;
  };

  // ---------- 7. Last checks on an answer before it is used ----------
  const bankAnswer = function (q, attrs, P, custom, el) {
    const a = innerAnswer.call(this, q, attrs, P, custom, el);
    if (!a) return a;
    const ql = low(q).replace(/^\s*(\d{1,2}(\.\d{1,2})*[.)]?|[a-h][.)]|q\d{1,2}[.:)]?)\s+(?=[a-z])/, '');
    const isChoice = !!el && (el.tagName === 'SELECT' || Array.isArray(el.__lfOpts));
    const av = low(Array.isArray(a.value) ? a.value[0] : a.value);
    if (/company|employer/i.test(a.key || '') && /dates?|from ?\/ ?to|title|position|address|phone|supervisor|reason|salary|duties/.test(ql) && a.key !== 'employment') return null;
    // a name only goes where your name is asked for
    if (/^(fullName|firstName|lastName|name|preferredName)$/.test(a.key || '') && /\bname of\b|\bname a\b/.test(ql) && !/your (full |legal |first |last )?name/.test(ql)) return null;
    if (/^(fullName|firstName|lastName|name|preferredName)$/.test(a.key || '') && /software|tool|ai\b|platform|product|company|school|program|reference|referee/.test(ql) && !/your (full |legal |first |last |preferred )?name/.test(ql)) return null;
    // sentence choices about sponsorship / authorization: pick by meaning, not by the first word
    if (isChoice && a.key === 'gpa' && /doctor|ph\.?d/.test(ql) && !/doctor|ph\.?d/.test(degreeText(P))) return null;
    if (isChoice && /^(needsSponsorship|workAuthorized|authNoSponsor|fact)$/.test(a.key || '') && /sponsor|authori[sz]/.test(ql)) {
      const opts = el.tagName === 'SELECT' ? [...el.options].map((o) => o.text).filter((x) => x && !/^select/i.test(x)) : el.__lfOpts.slice();
      if (opts.length >= 2 && opts.every((o) => o.length > 14)) {
        const F = facts(P);
        const okRe = /(do not|don't|does not|no longer|never|will not|won't) (currently )?(need|require)|without (employer |visa |any )?(sponsorship|support)|permanently authori[sz]ed|meet (this|the) requirement|i am (currently )?(legally )?authori[sz]ed to work for any|not (need|require)/i;
        const badRe = /(currently |will |may )(need|require)|do not meet|not (currently )?authori[sz]ed|require (employer |visa )?(sponsorship|support)(?! (now|in the future)? ?$)/i;
        const good = opts.findIndex((o) => okRe.test(o) && !/do not meet|but (i )?will|will (need|require) .{0,20}future|in the future,? (i )?will/i.test(o)), bad = opts.findIndex((o) => !okRe.test(o) && badRe.test(o));
        if (!jobForeign() && F.auth && !F.sponsor && good >= 0) return { key: a.key, value: opts[good] };
        if (!jobForeign() && F.sponsor && bad >= 0) return { key: a.key, value: opts[bad] };
        if (/temporary|permanent/i.test(opts.join(' '))) return null;
      }
    }
    // a text box asking whether you're authorized WITHOUT sponsorship gets the authorization answer, not the sponsorship one
    if (!isChoice && a.key === 'needsSponsorship' && /authori[sz]ed|eligible|legally (able|permitted)/.test(ql) && /without (requiring |needing |the need for )?(any )?(employer|visa|sponsor)/.test(ql)) { const F = facts(P); return F.auth && !F.sponsor ? { key: 'workAuthorized', value: 'Yes' } : null; }
    if (/^(cisgender|transgender|trans )/.test(av.trim())) return null;
    // a requirement question never gets the authorization answer (that would read as the opposite)
    if (a.key === 'workAuthorized' && /^(will|do|would) you .{0,40}(need|require)/.test(ql)) return null;
    // "what/where/which" asks for a value, never Yes/No
    if (!isChoice && /^(yes|no)$/.test(av) && /^(if [^,]{3,40}, )?(in )?(what|where|which|who|how many|when)\b/.test(ql)) return null;
    // names "if different" are left
    if (/^(fullName|firstName|lastName)$/.test(a.key || '') && /if different|if it differs/.test(ql)) return null;
    if (!isChoice && P.city && av.startsWith(low(P.city)) && /\bcity\b/.test(ql) && !/(your|which|what|current|reside|live|located|based|where|home|residence|enter|provide|address|mailing)\b.{0,25}\bcity|^city\b|city,? (state|and state)|location|state,? city|where .{0,30}(working|work) from/.test(ql)) return null;
    if (/\bi (currently )?live in\b|\bi'?m local\b|\bi am local\b/.test(av) && !/united states|\bu\.?s\.?\b|continental|country|usa/.test(av) && !(av.includes(low(P.city)) || av.includes(low(STATES[String(P.state || '').toUpperCase()] || '')))) return null;
    if (/^new york city$|^nyc$/.test(av) && !/new york|manhattan|brooklyn|queens|bronx/.test(low(P.city)) && !(a.key === 'fact' && /offices?\b|onsite|on-site|\bhub\b/.test(ql))) return null;
    // phone only where a phone is asked
    if (a.key === 'phone' && (String(q).length > 60 || /phonetic|pronunc|carrier|provider/.test(ql)) && !/(your|best|mobile|cell|contact|daytime) (phone|telephone|number)|phone number\s*[*:?]?\s*$/.test(ql)) return null;
    // hourly vs yearly
    if (!isChoice && /hourly|per hour|an hour\b/.test(ql) && !/salary|annual|yearly|per year|hourly\/salary|hourly or annual|whether the figure/.test(ql) && /^\d{5,}$/.test(String(Array.isArray(a.value) ? a.value[0] : a.value))) return null;
    // an essay box never gets a value like a country or a name
    if (!isChoice && /^(what|why|how|describe|tell)\b/.test(ql) && ql.length > 90 && /^(country|location|city|state|fullName|firstName|lastName|currentTitle|currentCompany)$/.test(a.key || '')) return null;
    if (a.key === 'veteran' && (!/veteran|served|armed forces|military (service|status|member)|active duty|reserv/.test(ql) || /housing|vendor|property|spouse|family/.test(ql))) return null;
    if (a.key === 'beenHere' && /\bapplied\b|interviewed/.test(ql)) return null;
    if (a.key === 'beenHere' && /worked( directly| closely| hands.on)? (on|in|with|alongside)\b|worked hands.on|experience|(at|for|in) (a|an|any) (tech|software|saas|startup|start-up|agency|bank|consult|company|companies|organi[sz]ation|firm|role|team|similar|b2b|fortune)|(tech|saas|startup) compan/.test(ql)) return null;
    // a language you don't have is never answered Yes in a text box
    if (!isChoice && /^yes/.test(av) && LANGS.test(ql) && !(P.languages || []).some((l) => ql.includes(low(l.name || l)) && !/english/.test(low(l.name || l)))) return null;
    if (a.key === 'gpa' && /doctor|ph\.?d/.test(ql) && !/doctor|ph\.?d/.test(degreeText(P))) return null;
    if (a.key === 'school' && /experience|leadership|list your|example|if your school selection|other,? please/.test(ql)) return null;
    // a relocation answer only to a relocation question
    if (a.key === 'relocate' && (/assistance|package|reimburse|bonus|stipend|benefit|without relocat|plan(ning)? to/.test(ql) || !/(willing|open|able|consider|would you|interested|prepared|ready|happy).{0,40}relocat|relocat\w*\??$|^relocat|relocat\w* (to|for)/.test(ql))) return null;
    return a;
  };

  const bankPick0 = function (opts0, val) {
    const opts = (opts0 || []).map((o) => String(o).replace(/[’‘]/g, "'").replace(/[“”]/g, '"'));
    const v = String(Array.isArray(val) ? val[0] : val || '');
    const vv = Array.isArray(val) ? val.map((x) => String(x).replace(/[’‘]/g, "'").replace(/[“”]/g, '"')) : String(val || '').replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
    let i = origPick(opts, vv);
    if (i >= 0) return i;
    // "Job board" style answers for how you heard
    const bad = (o) => /prefer|wish|decline|self.describe|choose not/i.test(o);
    if (/not (a )?(protected )?veteran|not a veteran/i.test(v)) { i = opts.findIndex((o) => !bad(o) && (/^no\b/i.test(o) || /\bnot (a |an )?(protected )?veteran/i.test(o))); if (i >= 0) return i; }
    if (/^no,? i (do not|don't) have a disability/i.test(v)) { i = opts.findIndex((o) => !bad(o) && (/^no\b/i.test(o) || /(do not|don't) have a disability/i.test(o))); if (i >= 0) return i; }
    if (opts.length >= 20 && opts.some((o) => /^(accounting|biology|chemistry|economics)$/i.test(o)) && /\s/.test(v)) { const w = v.split(/\s+/)[0].toLowerCase(); i = opts.findIndex((o) => o.toLowerCase() === w); if (i >= 0) return i; }
    if (/job ?board/i.test(v)) { i = opts.findIndex((o) => /^(online )?job ?boards?|^job (board|posting|site)|^other (online )?job ?boards?|^job board - other|^job posting|^other online job/i.test(o) && !/employee|internal|referral/i.test(o)); if (i >= 0) return i; }
    return -1;
  };
  const bankPick = function (opts0, val) {
    if (/^(united states|usa|u\.s\.a?\.?|us|america)( of america)?$/i.test(String(Array.isArray(val) ? val[0] : val || '').trim())) { const i = (opts0 || []).findIndex((o) => /^\s*(united states( of america)?|usa|u\.s\.a?\.?|us)\s*(\(.*\))?$/i.test(String(o))); if (i >= 0) return i; }
    const Pn = (() => { try { return window.__jaProfile || {}; } catch { return {}; } })(); const city = low(Pn.city || '');
    const badLocal = (o) => /^(cisgender|transgender|trans )/.test(low(o)) || (/\bi (currently )?live in\b|\bi'?m local\b|\bi am local\b/.test(low(o)) && !/united states|\bu\.?s\.?\b|continental|country|usa/.test(low(o)) && !(city && low(o).includes(city)));
    if ((opts0 || []).some(badLocal)) { const keep = opts0.map((o) => (badLocal(o) ? '\u0000' : o)); const i = bankPick0(keep, val); return i >= 0 && keep[i] !== '\u0000' ? i : -1; }
    return bankPick0(opts0, val);
  };

  const API = { answerFor: bankAnswer, pickIndex: bankPick };
  globalThis.JABank = {
    wrap(baseAnswer, basePick) { origAnswer = baseAnswer; origPick = basePick; return API; },
    _test: { meaning, jobForeign, facts, pageLoc, GUARDS },
  };
})();
