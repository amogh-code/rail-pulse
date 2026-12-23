import { WHY } from './engine.js';
export const REASON = {
  [WHY.STOP]: ['Held', 'M12 3a4 4 0 0 1 4 4v4a4 4 0 0 1-8 0V7a4 4 0 0 1 4-4zM12 15v6M8 21h8'],
  [WHY.FOLLOW]: ['Stuck behind', 'M3 14h7v-4H3zM14 14h7v-4h-7zM3 18h18'],
  [WHY.CROSS]: ['One track, two trains', 'M3 9h8M11 9l-3-3M11 9l-3 3M21 15h-8M13 15l3-3M13 15l3 3'],
  [WHY.TRAINSET]: ['Same coaches', 'M5 9a7 7 0 0 1 13-2M18 3v4h-4M19 15a7 7 0 0 1-13 2M6 21v-4h4'],
  [WHY.PLATFORM]: ['No free platform', 'M4 20V6h9a4 4 0 0 1 0 8H4M3 20h18'],
  [WHY.GIVEWAY]: ['Gave way', 'M12 20L3 5h18z'],
  [WHY.SLOW]: ['Crawled in fog', 'M4 8h12M7 12h13M4 16h10'],
};
export const icon = why => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${REASON[why][1]}"/></svg>`;
export const clock = t => { const m = ((Math.round(t) % 1440) + 1440) % 1440; return `${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const HINDI = { NDLS: 'नई दिल्ली', DLI: 'पुरानी दिल्ली', HWH: 'हावड़ा', CSMT: 'मुंबई सीएसएमटी', MMCT: 'मुंबई सेंट्रल', MAS: 'चेन्नई सेंट्रल', CNB: 'कानपुर सेंट्रल', PRYJ: 'प्रयागराज', DDU: 'पं. दीनदयाल उपाध्याय', ET: 'इटारसी', NGP: 'नागपुर', BPL: 'भोपाल', BZA: 'विजयवाड़ा', KYN: 'कल्याण', GZB: 'गाज़ियाबाद', SDAH: 'सियालदह', LKO: 'लखनऊ', PNBE: 'पटना', GAYA: 'गया', JP: 'जयपुर', ADI: 'अहमदाबाद', ST: 'सूरत', BRC: 'वडोदरा', PUNE: 'पुणे', SC: 'सिकंदराबाद', SBC: 'बेंगलुरु', AGC: 'आगरा कैंट', MTJ: 'मथुरा', GWL: 'ग्वालियर', VGLJ: 'झांसी', KOTA: 'कोटा', RTM: 'रतलाम', JBP: 'जबलपुर', R: 'रायपुर', BSP: 'बिलासपुर', TATA: 'टाटानगर', KGP: 'खड़गपुर', ASN: 'आसनसोल', DHN: 'धनबाद', RNC: 'रांची', BBS: 'भुवनेश्वर', VSKP: 'विशाखापत्तनम', GHY: 'गुवाहाटी', NJP: 'न्यू जलपाईगुड़ी', KIR: 'कटिहार', GKP: 'गोरखपुर', BSB: 'वाराणसी', MB: 'मुरादाबाद', UMB: 'अंबाला कैंट', LDH: 'लुधियाना', ASR: 'अमृतसर', JAT: 'जम्मू तवी', TVC: 'तिरुवनंतपुरम', ERS: 'एर्नाकुलम', MDU: 'मदुरै', CBE: 'कोयंबटूर', MAO: 'मडगांव', BSL: 'भुसावल', MMR: 'मनमाड', JU: 'जोधपुर', BKN: 'बीकानेर', NZM: 'हज़रत निज़ामुद्दीन', ANVT: 'आनंद विहार', ALJN: 'अलीगढ़', TDL: 'टूंडला', BVI: 'बोरीवली', TNA: 'ठाणे', DDJ: 'दमदम', BWN: 'बर्द्धमान', PURI: 'पुरी', CAPE: 'कन्याकुमारी', TPTY: 'तिरुपति', RU: 'रेणिगुंटा', GTL: 'गुंतकल', WADI: 'वाडी', SUR: 'सोलापुर', UBL: 'हुबली', MYS: 'मैसूरु', LTT: 'लोकमान्य तिलक टर्मिनस', MFP: 'मुज़फ़्फ़रपुर', SPJ: 'समस्तीपुर', BE: 'बरेली', SRE: 'सहारनपुर', DDN: 'देहरादून', HW: 'हरिद्वार', AYC: 'अयोध्या कैंट', CDG: 'चंडीगढ़' };
const KIND = { RAJ: 'Rajdhani', SHT: 'Shatabdi', VNDB: 'Vande Bharat', DRNT: 'Duronto', TEJ: 'Tejas', GBR: 'Garib Rath', JSH: 'Jan Shatabdi', SUF: 'Superfast', MEX: 'Express', AMTB: 'Amrit Bharat', TOD: 'Special', PAS: 'Passenger', MEMU: 'MEMU', DMU: 'DEMU', EMU: 'EMU', SUB: 'Local' };
export function trainName(world, t) { const q = world.trains[t], a = world.stop[world.off[t]], b = world.stop[world.off[t + 1] - 1]; return { num: q.num, kind: KIND[world.cats[q.cat]], from: world.stations[a].name, to: world.stations[b].name }; }
