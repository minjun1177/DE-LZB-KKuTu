/**
 * Rule the words! KKuTu Online
 *
 * Rebuilds the kkutu_manner_ko / kkutu_manner_en cache from the word tables.
 *
 * classic.js stores there, per character, whether any word can continue from it:
 *   column = <game type>_<options>, options = X (injeong) + L (no loanword) + S (strict)
 * The game only computes a value while it is NULL, so a stored FALSE stays wrong
 * after words are added. Run this after every bulk change to kkutu_ko / kkutu_en.
 *
 *   node Server/lib/sub/manner_maker.js          # preview, writes nothing
 *   node Server/lib/sub/manner_maker.js --yes    # save
 */

const Const = require('../const');
const Classic = require('../Game/games/classic');

const INJEONG = Const.KOR_FLAG.INJEONG;
const LOANWORD = Const.KOR_FLAG.LOANWORD;

function optionKeys(letters){
	return letters.split('').reduce(function(keys, l){ return keys.concat(keys.map(function(k){ return k + l; })); }, [ '' ]);
}
// Same filters as produce() in classic.js
function koFilter(key){
	return [
		key.includes('X') ? "flag >= 0" : `flag & ${INJEONG} = 0`,
		key.includes('L') ? `flag & ${LOANWORD} = 0` : "true",
		key.includes('S') ? `(type ~ '${Const.KOR_STRICT.source}' AND flag <= 3)` : `type ~ '${Const.KOR_GROUP.source}'`
	].join(" AND ");
}
// side: which end of the word must match; more: how many letters must follow (or precede) it.
// shortcut: KKT with the 3-2 option (sami) alternates 2 and 3 letters under the same key; 3 is used here,
// split the key in classic.js if that option ever needs its own answer.
const LANGS = {
	ko: {
		options: optionKeys("XLS"),
		filter: koFilter,
		games: {
			KSH: { side: "left", more: ">= 1" },
			KKT: { side: "left", more: "= 2" },
			KAP: { side: "right", more: ">= 1" }
		},
		maxKey: 1,
		chars: "SELECT left(_id, 1) AS c FROM kkutu_ko UNION SELECT right(_id, 1) FROM kkutu_ko UNION SELECT _id FROM kkutu_manner_ko"
	},
	en: {
		options: optionKeys("X"),
		filter: function(){ return `_id ~* '${Const.ENG_ID.source}'`; },
		games: {
			ESH: { side: "left", more: ">= 3" },
			EKT: { side: "left", more: ">= 2" }
		},
		maxKey: 3,
		chars: "SELECT right(_id, 3) AS c FROM kkutu_en UNION SELECT right(_id, 1) FROM kkutu_en UNION SELECT _id FROM kkutu_manner_en"
	}
};
function columnsOf(lang){
	var L = LANGS[lang];

	return Object.keys(L.games).reduce(function(R, game){
		return R.concat(L.options.map(function(o){ return { name: game + "_" + o, game: game, option: o }; }));
	}, []);
}
function subCharOf(game, char){
	return Classic.getSubChar.call({ mode: Const.GAME_TYPE.indexOf(game) }, char);
}
// open: { column name: Set of keys some word can continue from }
function buildRows(lang, chars, open){
	var columns = columnsOf(lang);

	return chars.map(function(c){
		return [ c ].concat(columns.map(function(col){
			var sub = subCharOf(col.game, c);

			return open[col.name].has(c) || (sub !== undefined && open[col.name].has(sub));
		}));
	});
}
async function loadOpen(client, lang){
	var L = LANGS[lang];
	var columns = columnsOf(lang);
	var open = {};
	var selects = [];

	columns.forEach(function(col){ open[col.name] = new Set(); });
	for(let len = 1; len <= L.maxKey; len++) for(const side of [ "left", "right" ]){
		const cols = columns.filter(function(col){ return L.games[col.game].side == side; });

		if(!cols.length) continue;
		selects.push({ cols: cols, sql: `SELECT ${side}(_id, ${len}) AS c, ${cols.map(function(col){
			return `bool_or(char_length(_id) - ${len} ${L.games[col.game].more} AND ${L.filter(col.option)}) AS "${col.name}"`;
		}).join(", ")} FROM kkutu_${lang} WHERE char_length(_id) > ${len} GROUP BY 1` });
	}
	for(const s of selects) (await client.query(s.sql)).rows.forEach(function(row){
		s.cols.forEach(function(col){ if(row[col.name]) open[col.name].add(row.c); });
	});
	return open;
}
async function rebuild(client, lang, save){
	var table = `kkutu_manner_${lang}`;
	var columns = columnsOf(lang);
	var chars = (await client.query(LANGS[lang].chars)).rows.map(function(r){ return r.c; }).filter(Boolean);
	var rows = buildRows(lang, chars, await loadOpen(client, lang));
	var old = {};
	var count = { rows: 0, nulls: 0, toTrue: 0, toFalse: 0 };

	if(!rows.length) throw new Error(`kkutu_${lang} is empty`);
	(await client.query(`SELECT * FROM ${table}`)).rows.forEach(function(r){ old[r._id] = r; });
	rows.forEach(function(row){
		var before = old[row[0]];

		if(!before) count.rows++;
		else columns.forEach(function(col, i){
			var was = before[col.name];

			if(was === null || was === undefined) count.nulls++;
			else if(was !== row[i + 1]) count[row[i + 1] ? "toTrue" : "toFalse"]++;
		});
	});
	console.log(`${table}: ${rows.length} characters, ${count.rows} new rows, ${count.nulls} empty values filled, `
		+ `${count.toTrue} wrong FALSE -> TRUE, ${count.toFalse} wrong TRUE -> FALSE`);
	if(!save) return count;

	var names = columns.map(function(col){ return `"${col.name}"`; });

	await client.query(`ALTER TABLE ${table} ${names.map(function(n){ return `ADD COLUMN IF NOT EXISTS ${n} boolean`; }).join(", ")}`);
	await client.query(`INSERT INTO ${table} (_id, ${names.join(", ")})
		SELECT * FROM unnest($1::text[], ${names.map(function(n, i){ return `$${i + 2}::boolean[]`; }).join(", ")})
		ON CONFLICT (_id) DO UPDATE SET ${names.map(function(n){ return `${n} = EXCLUDED.${n}`; }).join(", ")}`,
		rows[0].map(function(_, i){ return rows.map(function(row){ return row[i]; }); }));
	return count;
}
async function main(Pg, save){
	var client = await Pg.connect();

	try{
		await client.query(save ? "BEGIN" : "BEGIN READ ONLY");
		for(const lang of Object.keys(LANGS)) await rebuild(client, lang, save);
		await client.query(save ? "COMMIT" : "ROLLBACK");
		console.log(save ? "Saved." : "Preview only. Add --yes to save.");
	}catch(err){
		await client.query("ROLLBACK").catch(function(){});
		throw err;
	}finally{
		client.release();
	}
}

module.exports = { buildRows, columnsOf, rebuild };

if(require.main === module){
	const args = process.argv.slice(2);

	if(args.some(function(a){ return a != "--yes"; })){
		console.log("Usage: node Server/lib/sub/manner_maker.js [--yes]");
		process.exit(args.includes("--help") ? 0 : 1);
	}
	const { Pool } = require('pg');
	const GLOBAL = require('./global.json');
	const Pg = new Pool({
		user: GLOBAL.PG_USER, password: GLOBAL.PG_PASSWORD, host: GLOBAL.PG_HOST, port: GLOBAL.PG_PORT,
		database: process.env.KKUTU_DB || GLOBAL.PG_DATABASE
	});

	main(Pg, args.includes("--yes")).then(function(){ return Pg.end(); }, function(err){
		console.error(err);
		process.exit(1);
	});
}
