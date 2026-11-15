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

/**
 * 볕뉘 수정사항:
 * Login 을 Passport 로 수행하기 위한 수정
 */

var WS		 = require("ws");
var Express	 = require("express");
var Exession = require("express-session");
var Redission= require("connect-redis")(Exession);
var Redis	 = require("redis");
var Parser	 = require("body-parser");
var Crypto	 = require("crypto");
var Server	 = Express();
var DB		 = require("./db");
var JLog	 = require("../sub/jjlog");
var WebInit	 = require("../sub/webinit");
var GLOBAL	 = require("../sub/global.json");
var Secure = require('../sub/secure');
//볕뉘 수정
var passport = require('passport');
//볕뉘 수정 끝
var Const	 = require("../const");
var https	 = require('https');
var fs		 = require('fs');

var Language = {
	'ko_KR': require("./lang/ko_KR.json"),
	'en_US': require("./lang/en_US.json")
};
//볕뉘 수정
var ROUTES = [
	"major", "consume", "admin", "login"
];
//볕뉘 수정 끝
var page = WebInit.page;
var gameServers = [];

WebInit.MOBILE_AVAILABLE = [
	"portal", "main", "kkutu"
];
// Well-known values (legacy defaults, placeholder strings) are treated as unset.
const PUBLIC_SESSION_SECRETS = [ "kkutu", "Your long random session secret Here", "kkutu-test-session-secret-change-me" ];
const SESSION_SECRET_KEY = "KKuTu_SessionSecret";
const GAME_RECONNECT_DELAY = 5000;
var RedisClient = Redis.createClient(process.env.REDIS_URL);
var session;
var pending = 2; // Accept connections only after both the session secret and DB are ready.

require("../sub/checkpub");

JLog.info("<< KKuTu Web >>");
Server.set('views', __dirname + "/views");
Server.set('view engine', "pug");
// Behind a local reverse proxy (e.g., nginx), trust X-Forwarded-* headers from loopback.
// This prevents https redirect loops and restores correct client IP/protocol.
Server.set('trust proxy', 'loopback');
Server.use(Express.static(__dirname + "/public"));
Server.use(Parser.urlencoded({ extended: true }));
Server.use(function(req, res, next){
	session(req, res, next);
});
getSessionSecret(function(secret){
	session = Exession({
		store: new Redission({
			client: RedisClient,
			ttl: 3600 * 12
		}),
		secret: secret,
		resave: false,
		saveUninitialized: true
	});
	listen();
});
//볕뉘 수정
Server.use(passport.initialize());
Server.use(passport.session());
Server.use((req, res, next) => {
	if(req.session.passport) {
		delete req.session.passport;
	}
	next();
});	
Server.use((req, res, next) => {
	if(Const.IS_SECURED || Const.WAF) {
		if(!req.secure) {
			let url = 'https://' + req.hostname + req.originalUrl;
			res.status(302).redirect(url);
		} else {
			next();
		}
	} else {
		next();
	}
});
//볕뉘 수정 끝
WebInit.init(Server, true);
DB.ready = function(){
	setInterval(function(){
		var q = [ 'createdAt', { $lte: Date.now() - 3600000 * 12 } ];

		DB.session.remove(q).on();
	}, 600000);
	setInterval(function(){
		gameServers.forEach(function(v){
			// 연결 중(CONNECTING)인 소켓에 send하면 예외가 발생해 웹 서버가 죽는다.
			if(v.socket && v.socket.readyState == WS.OPEN) v.send('seek');
			else v.seek = undefined;
		});
	}, 4000);
	JLog.success("DB is ready.");

	DB.kkutu_shop_desc.find().on(function($docs){
		var i, j;

		for(i in Language) flush(i);
		function flush(lang){
			var db;

			Language[lang].SHOP = db = {};
			for(j in $docs){
				db[$docs[j]._id] = [ $docs[j][`name_${lang}`], $docs[j][`desc_${lang}`] ];
			}
		}
	});
	listen();
};
// Session cookie signing key. Uses KKT_SESSION_SECRET or global.json's SESSION_SECRET.
// If unset, generates a random secret in Redis so all web workers share it and logins persist across restarts.
function getSessionSecret(callback){
	var secret = process.env['KKT_SESSION_SECRET'] || GLOBAL.SESSION_SECRET;

	if(secret && !PUBLIC_SESSION_SECRETS.includes(secret)) return callback(secret);
	JLog.warn("SESSION_SECRET is not set. Using a random secret kept in Redis.");
	// Use SETNX followed by GET so that even if multiple workers start concurrently, only the first generated value is used.
	RedisClient.setnx(SESSION_SECRET_KEY, Crypto.randomBytes(48).toString('hex'), function(){
		RedisClient.get(SESSION_SECRET_KEY, function(err, saved){
			if(err || !saved){
				JLog.error("Failed to load the session secret from Redis: " + err);
				return process.exit(1);
			}
			callback(saved);
		});
	});
}
function listen(){
	if(--pending) return;
	Server.listen(Number(GLOBAL.KKT_PORTAL_HTTP_PORT) || 80); // reverse-proxy friendly
	if((Const.IS_SECURED || Const.WAF) && !GLOBAL.KKT_PORTAL_BEHIND_PROXY) {
		https.createServer(Secure(), Server).listen(Number(GLOBAL.KKT_PORTAL_HTTPS_PORT) || 443);
	}
}
Const.MAIN_PORTS.forEach(function(v, i){
	var KEY = process.env['WS_KEY'];
	var protocol = Const.IS_SECURED || Const.WAF ? 'wss' : 'ws';
	gameServers[i] = new GameClient(KEY, `${protocol}://${GLOBAL.GAME_SERVER_HOST}:${v}/${KEY}`);
});
function GameClient(id, url){
	var my = this;

	my.id = id;
	my.send = function(type, data){
		if(!data) data = {};
		data.type = type;

		if(!my.socket || my.socket.readyState != WS.OPEN) return false;
		try{
			my.socket.send(JSON.stringify(data));
		}catch(e){
			return false;
		}
		return true;
	};
	function connect(){
		var socket = my.socket = new WS(url, {
			perMessageDeflate: false,
			rejectUnauthorized: false,
			headers: { 'x-kkutu-web-key': Const.WEB_SERVER_KEY }
		});

		socket.on('open', function(){
			JLog.info(`Game server #${my.id} connected`);
		});
		socket.on('error', function(err){
			JLog.warn(`Game server #${my.id} has an error: ${err.toString()}`);
		});
		socket.on('close', function(code){
			JLog.error(`Game server #${my.id} closed: ${code}`);
			socket.removeAllListeners();
			socket.on('error', function(){});
			if(my.socket === socket) delete my.socket;
			my.seek = undefined;
			// 게임 서버가 재시작되어도 웹 서버를 다시 켜지 않아도 되도록 다시 연결한다.
			setTimeout(connect, GAME_RECONNECT_DELAY);
		});
		socket.on('message', function(data){
			var i;

			try{
				data = JSON.parse(data);
			}catch(e){
				return JLog.warn(`Invalid message from game server #${my.id}`);
			}
			switch(data.type){
				case "seek":
					my.seek = data.value;
					break;
				case "narrate-friend":
					for(i in data.list){
						if(gameServers[i]) gameServers[i].send('narrate-friend', { id: data.id, s: data.s, stat: data.stat, list: data.list[i] });
					}
					break;
				default:
			}
		});
	}
	connect();
}
ROUTES.forEach(function(v){
	require(`./routes/${v}`).run(Server, WebInit.page);
});
// Show the game screen if a server is selected, otherwise show the portal.
Server.get("/", function(req, res){
	var server = req.query.server;

	DB.session.findOne([ '_id', req.session.id ]).on(function($ses){
		var id = req.session.id;

		if($ses && $ses.profile){
			if(!global.isPublic) $ses.profile.sid = $ses._id;
			req.session.profile = $ses.profile;
			id = $ses.profile.sid;
		}else{
			delete req.session.profile;
		}
		page(req, res, Const.MAIN_PORTS[server] ? "kkutu" : "portal", {
			_page: "kkutu",
			_id: id,
			PORT: Const.MAIN_PORTS[server],
			ROOM_PORT: Const.ROOM_PORTS[server],
			HOST: req.hostname,
			PROTOCOL: Const.IS_SECURED || Const.WAF ? "wss" : "ws",
			MOREMI_PART: Const.MOREMI_PART,
			AVAIL_EQUIP: Const.AVAIL_EQUIP,
			CATEGORIES: Const.CATEGORIES,
			GROUPS: Const.GROUPS,
			MODE: Const.GAME_TYPE,
			RULE: Const.RULE,
			OPTIONS: Const.OPTIONS,
			NICKNAME_LIMIT: GLOBAL.NICKNAME_LIMIT,
			KO_INJEONG: Const.KO_INJEONG,
			EN_INJEONG: Const.EN_INJEONG,
			KO_THEME: Const.KO_THEME,
			EN_THEME: Const.EN_THEME,
			IJP_EXCEPT: Const.IJP_EXCEPT,
			ogImage: "https://kkutu.delzb.app/img/kkutu/logo.png",
			ogURL: "https://kkutu.delzb.app/",
			ogTitle: "글자로 놀자! 끄투 온라인",
			ogDescription: "끝말잇기가 이렇게 박진감 넘치는 게임이었다니!"
		});
	});
});

Server.get("/servers", function(req, res){
	var list = [];

	gameServers.forEach(function(v, i){
		// list[i] = v.seek + 400; // lol
		list[i] = v.seek;
	});
	res.send({ list: list, max: Const.KKUTU_MAX, ports: Const.MAIN_PORTS });
});

Server.get("/legal/:page", function(req, res){
	// req.params는 URL 디코딩되므로(%2F → /) 다른 경로의 템플릿을 렌더링하지 못하도록 이름을 제한한다.
	if(!/^[\w\- ]+$/.test(req.params.page)) return res.sendStatus(404);
	page(req, res, "legal/"+req.params.page);
})