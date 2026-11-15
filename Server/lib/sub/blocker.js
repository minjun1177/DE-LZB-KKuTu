/**
 * Rule the words! DE LZB KKuTu
 * You can see this file in <https://github.com/minjun1177/DE-LZB-KKuTu>
 */

/**
 * Shared access restriction (IP block / auto-ban) logic
 *
 * Keeps ban rules unified across game master (lobby) and slaves (game rooms).
 */
const GLOBAL = require("./global.json");
const JLog = require("./jjlog");
const DCWH = require("./dcwh");
const MainDB = require("../Web/db");

const BAD_CHAT_REGEXP = new RegExp([
	"느으*[^가-힣]*금마?",
	"니[^가-힣]*(엄|앰|엠)",
	"(ㅄ|ㅅㅂ|ㅂㅅ)",
	"미친(년|놈)?",
	"(병|븅|빙)[^가-힣]*신",
	"보[^가-힣]*지",
	"(새|섀|쌔|썌)[^가-힣]*(기|끼)",
	"섹[^가-힣]*스",
	"(시|씨|쉬|쒸)이*입?[^가-힣]*(발|빨|벌|뻘|팔|펄)",
	"십[^가-힣]*새",
	"씹",
	"(애|에)[^가-힣]*미",
	"자[^가-힣]*지",
	"존[^가-힣]*나",
	"좆|죶",
	"지[^가-힣]*랄",
	"창[^가-힣]*(녀|년|놈)",
	"fuck",
	"sex"
].join('|'), 'i');

exports.addDate = function(num){
	if(isNaN(num)) return;
	return Date.now() + num * 24 * 60 * 60 * 1000;
};
exports.hasBadWord = function(text){
	return typeof text === 'string' && BAD_CHAT_REGEXP.test(text);
};
exports.safeSocketSend = function(socket, text){
	if(!socket || socket.readyState !== 1) return false;
	try{
		socket.send(text);
		return true;
	}catch(e){
		return false;
	}
};
// Determine the client IP used for blocking. X-Forwarded-For can be spoofed by clients,
// so only trust it behind a WAF (Cloudflare) or when USE_X_FORWARDED_FOR is enabled.
exports.getRemoteAddress = function(info){
	var forwardedFor = info.headers['x-forwarded-for'];
	var forwardedIp = forwardedFor ? forwardedFor.split(',')[0].trim() : null;
	var direct = info.socket.remoteAddress;

	if(!GLOBAL.WAF && !GLOBAL.USER_BLOCK_OPTIONS.USE_X_FORWARDED_FOR) return direct;
	return info.headers['cf-connecting-ip'] || forwardedIp || direct;
};
function reject($c, reasonBlocked, ipBlockedUntil){
	exports.safeSocketSend($c.socket, JSON.stringify({
		type: 'error',
		code: 446,
		reasonBlocked: reasonBlocked,
		ipBlockedUntil: ipBlockedUntil
	}));
	if($c.socket) $c.socket.close();
}
/**
 * Close connection if the connecting IP is blocked, otherwise call next.
 * @param release	Whether to lift expired blocks (only the master receiving initial connections releases them)
 */
exports.checkIpBlock = function($c, next, release){
	var opts = GLOBAL.USER_BLOCK_OPTIONS || {};
	var blockIp = $c.remoteAddress;

	if(!opts.USE_MODULE) return next();
	if(opts.BLOCK_IP_ONLY_FOR_GUEST && !$c.guest) return next();
	if(!blockIp) return next();

	MainDB.ip_block.findOne([ '_id', blockIp ]).on(function($body){
		var ipBlockedUntil;

		if(!$body || !$body.reasonBlocked) return next();
		ipBlockedUntil = Number($body.ipBlockedUntil);
		if(isNaN(ipBlockedUntil)) ipBlockedUntil = 0;
		if(ipBlockedUntil === -1 || ipBlockedUntil > Date.now()){
			reject($c, $body.reasonBlocked, ipBlockedUntil);
			DCWH.sendDiscordWebhookOnJoinBaneduser($c.id, blockIp, $body.reasonBlocked, $body.ipBlockedUntil || "Unknown", GLOBAL.IS_DISCORD_WEBHOOK_ENGLISH);
			return;
		}
		if(release){
			// Unban if the ban duration has expired or is invalid.
			MainDB.ip_block.update([ '_id', blockIp ]).set([ 'ipBlockedUntil', 0 ], [ 'reasonBlocked', null ]).on();
			if(ipBlockedUntil > 0){
				JLog.info(`IP 주소 ${blockIp}의 이용제한이 해제되었습니다.`);
				DCWH.sendDiscordWebhookOnIPUnban(blockIp, GLOBAL.IS_DISCORD_WEBHOOK_ENGLISH);
			}
		}
		next();
	});
};
/**
 * Count abusive chat occurrences toward the auto-ban threshold (MAX_BAD_COUNT_ON_CHAT times within BAD_CLEAR_SECOND).
 * @param gaming	Whether the room is currently in-game (words submitted during gameplay are not counted)
 */
exports.shouldAutobanByBadChat = function($c, text, gaming){
	if(!GLOBAL.USE_AUTOBAN) return false;
	if(!exports.hasBadWord(text)) return false;
	if(gaming) return false;

	const autoban = GLOBAL.AUTOBAN || {};
	let clearSecond = Number(autoban.BAD_CLEAR_SECOND);
	let maxCount = Number(autoban.MAX_BAD_COUNT_ON_CHAT);
	const now = Date.now();

	if(isNaN(clearSecond) || clearSecond < 1) clearSecond = 60;
	if(isNaN(maxCount) || maxCount < 1) maxCount = 1;

	if(!$c._badChatExpireAt || now > $c._badChatExpireAt) $c._badChatCount = 0;
	$c._badChatCount = ($c._badChatCount || 0) + 1;
	$c._badChatExpireAt = now + (clearSecond * 1000);

	return $c._badChatCount >= maxCount;
};
// Block the connecting IP and disconnect the client. Returns true if blocked.
exports.applyAutoban = function($c, reasonKey){
	if(!GLOBAL.USE_AUTOBAN) return false;
	if(!MainDB.ip_block) return false;
	if(!$c) return false;
	if($c.admin || GLOBAL.ADMIN.indexOf($c.id) !== -1) return false;

	const blockIp = $c.remoteAddress;
	if(!blockIp) return false;

	const autoban = GLOBAL.AUTOBAN || {};
	const reasonText = (autoban.AUTOBAN_REASON || {})[reasonKey] || reasonKey;
	let reasonBlocked = reasonText;
	let ipBlockedUntil = -1;

	if(!autoban.IS_AUTOBAN_FOREVER){
		let days = Number(autoban.AUTOBAN_DAYS);
		if(isNaN(days) || days < 1) days = 1;
		reasonBlocked = `${autoban.AUTOBAN_MESSAGE || ''}${reasonText}`;
		ipBlockedUntil = exports.addDate(days);
	}

	MainDB.ip_block.findOne([ '_id', blockIp ]).on(function($body){
		if($body) MainDB.ip_block.update([ '_id', blockIp ]).set([ 'reasonBlocked', reasonBlocked ], [ 'ipBlockedUntil', ipBlockedUntil ]).on();
		else MainDB.ip_block.insert([ '_id', blockIp ], [ 'reasonBlocked', reasonBlocked ], [ 'ipBlockedUntil', ipBlockedUntil ]).on();
	});
	DCWH.sendDiscordWebhookOnAutoban($c.id, blockIp, reasonText, GLOBAL.IS_DISCORD_WEBHOOK_ENGLISH);
	reject($c, reasonBlocked, ipBlockedUntil);

	JLog.info(`[AutoBan] IP ${blockIp} blocked for ${$c.id} (${reasonText})`);
	return true;
};
