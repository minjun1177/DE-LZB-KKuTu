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

const LANG = [ "ko", "en" ];

var PgPool	 = require("pg").Pool;
var GLOBAL	 = require("../sub/global.json");
var JLog	 = require("../sub/jjlog");
var Collection = require("../sub/collection");
var Pub = require("../sub/checkpub");

Pub.ready = function(isPub){
	var Redis	 = require("redis").createClient(process.env.REDIS_URL);
    var Pg = new PgPool({
        user: GLOBAL.PG_USER,
        password: GLOBAL.PG_PASSWORD,
        port: GLOBAL.PG_PORT,
        database: GLOBAL.PG_DATABASE,
        host: GLOBAL.PG_HOST,
        // Use a single connection so queries execute in order. Disconnections are recovered on the next query via the pool.
        max: 1,
        idleTimeoutMillis: 0
    });
	var pgStarted = false;
	
	// Redis is required (also serves as the web server session store). The client auto-retries until connected before startup.
	Redis.on('connect', connectPg);
	Redis.on('error', function(err){
		JLog.error("Error from Redis: " + err);
	});
	// The pool emits an error when an idle connection drops (e.g., DB restart). Handling this prevents the process from crashing.
	Pg.on('error', function(err){
		JLog.error("Error from PostgreSQL: " + err);
	});
	function connectPg(){
		// Initialize only once because 'connect' fires on every reconnection (calling ready twice crashes the server due to port conflicts).
		if(pgStarted) return;
		pgStarted = true;
		tryPg();
	}
	function tryPg(){
		Pg.query("SELECT 1", function(err){
			if(err){
				JLog.error("Error when connect to PostgreSQL server: " + err.toString() + " (retrying in 5 seconds)");
				setTimeout(tryPg, 5000);
				return;
			}
			var redisAgent = new Collection.Agent("Redis", Redis);
			var mainAgent = new Collection.Agent("Postgres", Pg);
			
			var DB = exports;
			var i;
			
			DB.kkutu = {};
			DB.kkutu_cw = {};
			DB.kkutu_manner = {};
			
			DB.redis = new redisAgent.Table("KKuTu_Score");
			for(i in LANG){
				DB.kkutu[LANG[i]] = new mainAgent.Table("kkutu_"+LANG[i]);
				DB.kkutu_cw[LANG[i]] = new mainAgent.Table("kkutu_cw_"+LANG[i]);
				DB.kkutu_manner[LANG[i]] = new mainAgent.Table("kkutu_manner_"+LANG[i]);
			}
			DB.kkutu_injeong = new mainAgent.Table("kkutu_injeong");
			DB.kkutu_shop = new mainAgent.Table("kkutu_shop");
			DB.kkutu_shop_desc = new mainAgent.Table("kkutu_shop_desc");
			
			DB.session = new mainAgent.Table("session");
			DB.users = new mainAgent.Table("users");
			/* Enhanced User Block System [S] */
			DB.ip_block = new mainAgent.Table("ip_block");
			/* Enhanced User Block System [E] */
			
			if(exports.ready) exports.ready(Redis, Pg);
			else JLog.warn("DB.onReady was not defined yet.");
		});
	}
};