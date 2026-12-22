/**
 * Gen 4 (Diamond/Pearl/Platinum/HeartGold/SoulSilver) character table.
 *
 * Names are stored as 16-bit codes that follow the games' own font order, not
 * Unicode. Each string below holds the next 32 codes; \0 marks a code with no
 * character. Order checked against PKHeX and names in a real HeartGold save.
 */

/** Marks the end of a Gen 4 encoded string. */
export const CHAR_TERMINATOR = 0xFFFF;

const TABLE = [
  '\0　ぁあぃいぅうぇえぉおかがきぎくぐけげこごさざしじすずせぜそぞ', // 000
  'ただちぢっつづてでとどなにぬねのはばぱひびぴふぶぷへべぺほぼぽま', // 020
  'みむめもゃやゅゆょよらりるれろわをんァアィイゥウェエォオカガキギ', // 040
  'クグケゲコゴサザシジスズセゼソゾタダチヂッツヅテデトドナニヌネノ', // 060
  'ハバパヒビピフブプヘベペホボポマミムメモャヤュユョヨラリルレロワ', // 080
  'ヲン０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴ', // 0A0
  'ＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ', // 0C0
  '\0！？、。…・／「」『』（）♂♀＋ー×÷＝～：；．，♠♣♥♦★◎', // 0E0
  '○□△◇＠♪％☀☁☂☃①②③④⑤⑥⑦円♈♉♊♋♌♍♎♏←↑↓→►', // 100
  '＆0123456789ABCDEFGHIJKLMNOPQRSTU', // 120
  'VWXYZabcdefghijklmnopqrstuvwxyzÀ', // 140
  'ÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ⑧ØÙÚÛÜÝÞßà', // 160
  'áâãäåæçèéêëìíîïðñòóôõö⑨øùúûüýþÿŒ', // 180
  'œŞşªº⑩⑪⑫$¡¿!?,.⑬･/‘’“”„«»()♂♀+-*', // 1A0
  '#=&~:;⑯⑰⑱⑲⑳⑴⑵⑶⑷⑸@⑹%⑺⑻⑼⑽⑾⑿⒀⒁⒂⒃⒄ ⒅', // 1C0
  '⒆⒇⒈⒉⒊⒋⒌⒍°_＿⒎⒏', // 1E0
].join('');

/** Gen 4 character code -> Unicode character. */
export const CHAR_TO_UNICODE = new Map<number, string>();
/** Unicode character -> Gen 4 character code (the last, Latin, copy wins). */
export const UNICODE_TO_CHAR = new Map<string, number>();
for (let code = 0; code < TABLE.length; code++) {
  if (TABLE[code] === '\0') continue;
  CHAR_TO_UNICODE.set(code, TABLE[code]);
  UNICODE_TO_CHAR.set(TABLE[code], code);
}
// Typed variants of characters the games only have one of.
UNICODE_TO_CHAR.set("'", 0x01B3);
UNICODE_TO_CHAR.set('…', 0x00E5);
