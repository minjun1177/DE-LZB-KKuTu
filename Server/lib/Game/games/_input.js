/**
 * Rule the words! KKuTu Online
 * Copyright (C) 2017 JJoriping(op@jjo.kr)
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 * 
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 * 
 * You should have received a copy of the GNU General Public License
 * along with this program. If not, see <http://www.gnu.org/licenses/>.
 */
// 여러 규칙이 함께 쓰는 입력 변환 (한영타, 머)

const HANGUL_INITIAL_INDEX = { "ㄱ":0, "ㄲ":1, "ㄴ":2, "ㄷ":3, "ㄸ":4, "ㄹ":5, "ㅁ":6, "ㅂ":7, "ㅃ":8, "ㅅ":9, "ㅆ":10, "ㅇ":11, "ㅈ":12, "ㅉ":13, "ㅊ":14, "ㅋ":15, "ㅌ":16, "ㅍ":17, "ㅎ":18 };
const HANGUL_INITIAL_COMBINE = { "ㄱㄱ":"ㄲ", "ㄷㄷ":"ㄸ", "ㅂㅂ":"ㅃ", "ㅅㅅ":"ㅆ", "ㅈㅈ":"ㅉ" };
const HANGUL_MEDIAL_INDEX = { "ㅏ":0, "ㅐ":1, "ㅑ":2, "ㅒ":3, "ㅓ":4, "ㅔ":5, "ㅕ":6, "ㅖ":7, "ㅗ":8, "ㅘ":9, "ㅙ":10, "ㅚ":11, "ㅛ":12, "ㅜ":13, "ㅝ":14, "ㅞ":15, "ㅟ":16, "ㅠ":17, "ㅡ":18, "ㅢ":19, "ㅣ":20 };
const HANGUL_MEDIAL_COMBINE = { "ㅗㅏ":"ㅘ", "ㅗㅐ":"ㅙ", "ㅗㅣ":"ㅚ", "ㅜㅓ":"ㅝ", "ㅜㅔ":"ㅞ", "ㅜㅣ":"ㅟ", "ㅡㅣ":"ㅢ" };
const HANGUL_FINAL_INDEX = { "":0, "ㄱ":1, "ㄲ":2, "ㄳ":3, "ㄴ":4, "ㄵ":5, "ㄶ":6, "ㄷ":7, "ㄹ":8, "ㄺ":9, "ㄻ":10, "ㄼ":11, "ㄽ":12, "ㄾ":13, "ㄿ":14, "ㅀ":15, "ㅁ":16, "ㅂ":17, "ㅄ":18, "ㅅ":19, "ㅆ":20, "ㅇ":21, "ㅈ":22, "ㅊ":23, "ㅋ":24, "ㅌ":25, "ㅍ":26, "ㅎ":27 };
const HANGUL_FINAL_COMBINE = { "ㄱㅅ":"ㄳ", "ㄴㅈ":"ㄵ", "ㄴㅎ":"ㄶ", "ㄹㄱ":"ㄺ", "ㄹㅁ":"ㄻ", "ㄹㅂ":"ㄼ", "ㄹㅅ":"ㄽ", "ㄹㅌ":"ㄾ", "ㄹㅍ":"ㄿ", "ㄹㅎ":"ㅀ", "ㅂㅅ":"ㅄ", "ㄱㄱ":"ㄲ", "ㅅㅅ":"ㅆ" };

const KEYBOARD_EN_TO_KO = { "q":"ㅂ", "w":"ㅈ", "e":"ㄷ", "r":"ㄱ", "t":"ㅅ", "y":"ㅛ", "u":"ㅕ", "i":"ㅑ", "o":"ㅐ", "p":"ㅔ", "a":"ㅁ", "s":"ㄴ", "d":"ㅇ", "f":"ㄹ", "g":"ㅎ", "h":"ㅗ", "j":"ㅓ", "k":"ㅏ", "l":"ㅣ", "z":"ㅋ", "x":"ㅌ", "c":"ㅊ", "v":"ㅍ", "b":"ㅠ", "n":"ㅜ", "m":"ㅡ", "Q":"ㅃ", "W":"ㅉ", "E":"ㄸ", "R":"ㄲ", "T":"ㅆ", "O":"ㅒ", "P":"ㅖ" };
const KEYBOARD_KO_TO_EN = {}; 
for(const key in KEYBOARD_EN_TO_KO) KEYBOARD_KO_TO_EN[KEYBOARD_EN_TO_KO[key]] = key;
for(const combine of [ HANGUL_MEDIAL_COMBINE, HANGUL_FINAL_COMBINE ]){
	for(const pair in combine){
		if(KEYBOARD_KO_TO_EN[combine[pair]]) continue; 
		KEYBOARD_KO_TO_EN[combine[pair]] = KEYBOARD_KO_TO_EN[pair[0]] + KEYBOARD_KO_TO_EN[pair[1]];
	}
}
const HANGUL_INITIALS = Object.keys(HANGUL_INITIAL_INDEX);
const HANGUL_MEDIALS = Object.keys(HANGUL_MEDIAL_INDEX);
const HANGUL_FINALS = Object.keys(HANGUL_FINAL_INDEX);

/**
 * 한영타(hanyungta), 머(muuu) 특수규칙에 따라 입력을 바꾼다. 봇의 입력에는 쓰지 않는다.
 */
exports.convertInput = function(text, lang, opts){
	if(opts.hanyungta){
		// convert to ko or en
		if(lang == "ko"){
			const keyDecoded = text.split('').map(char => KEYBOARD_EN_TO_KO[char] || KEYBOARD_EN_TO_KO[char.toLowerCase()] || char).join('');
			text = composeHangulInput(keyDecoded) || keyDecoded;
		}else{
			text = decodeHangulKeystrokes(text);
		}
	}
	if(opts.muuu){
		/**
		 * 머 to 대
		 * 대 to 머
		 */
		text = text.replace(/[머대]/g, match => match === '머' ? '대' : '머');
	}
	return text;
};
exports.composeHangulInput = composeHangulInput;
function decodeHangulKeystrokes(input){ 
	return Array.from(input).map(function(char){
		var k = char.charCodeAt(0) - 0xAC00;

		if(k < 0 || k > 11171) return KEYBOARD_KO_TO_EN[char] || char;
		return KEYBOARD_KO_TO_EN[HANGUL_INITIALS[Math.floor(k / 588)]]
			+ KEYBOARD_KO_TO_EN[HANGUL_MEDIALS[Math.floor(k / 28) % 21]]
			+ (KEYBOARD_KO_TO_EN[HANGUL_FINALS[k % 28]] || "");
	}).join('');
}
function composeHangulInput(input){
	var parts;
	var out = "";
	var i;

	if(typeof input !== "string") return input;
	parts = input.split("/");
	for(i=0; i<parts.length; i++) out += composeHangulChunk(parts[i].trim());

	return out;
}
function composeHangulChunk(input){
	var chars;
	var out = "";
	var i = 0;
	var initial, medialRes, finalRes;
	var lead, leadPair, leadStep, vowel, tail;

	chars = Array.from(input);

	while(i < chars.length){
		lead = chars[i];
		leadPair = HANGUL_INITIAL_COMBINE[lead + (chars[i + 1] || "")];
		leadStep = (leadPair && HANGUL_MEDIAL_INDEX[chars[i + 2]] !== undefined) ? 2 : 1;
		if(leadStep === 2) lead = leadPair;
		initial = HANGUL_INITIAL_INDEX[lead];
		if(initial === undefined){
			out += lead;
			i++;
			continue;
		}

		medialRes = readMedial(chars, i + leadStep);
		if(!medialRes){
			out += lead;
			i += leadStep;
			continue;
		}

		vowel = medialRes.medial;
		finalRes = readFinal(chars, medialRes.next);
		tail = finalRes ? finalRes.final : "";
		out += String.fromCharCode(0xAC00 + (initial * 21 + HANGUL_MEDIAL_INDEX[vowel]) * 28 + HANGUL_FINAL_INDEX[tail]);
		i = finalRes ? finalRes.next : medialRes.next;
	}

	return out;
}
function readMedial(chars, index){
	var first = chars[index];
	var second = chars[index + 1];
	var combined;

	if(first == null) return null;
	if(HANGUL_MEDIAL_INDEX[first] === undefined) return null;

	if(second != null){
		combined = HANGUL_MEDIAL_COMBINE[first + second];
		if(combined) return { medial: combined, next: index + 2 };
	}
	return { medial: first, next: index + 1 };
}
function readFinal(chars, index){
	var first = chars[index];
	var second = chars[index + 1];
	var cluster;

	if(first == null) return null;
	if(HANGUL_FINAL_INDEX[first] === undefined || HANGUL_FINAL_INDEX[first] === 0) return null;

	if(second != null){
		cluster = HANGUL_FINAL_COMBINE[first + second];
		if(cluster && HANGUL_FINAL_INDEX[cluster] !== undefined && HANGUL_MEDIAL_INDEX[chars[index + 2]] === undefined){
			return { final: cluster, next: index + 2 };
		}
	}

	if(HANGUL_MEDIAL_INDEX[second] !== undefined) return null;
	return { final: first, next: index + 1 };
}
