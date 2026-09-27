// Usage: node cosmetic.mjs <url> <json {classes,ids,hrefs}>  → prints injected CSS
import { FiltersEngine } from '@ghostery/adblocker';
import fs from 'fs';
const lists = ['easylist_general_hide.txt', 'easylist_specific_hide.txt'].map(f => fs.readFileSync(new URL('./lists/' + f, import.meta.url), 'utf8')).join('\n');
const engine = FiltersEngine.parse(lists, { loadCosmeticFilters: true, loadNetworkFilters: false });
const [url, json] = process.argv.slice(2);
const { classes, ids, hrefs } = JSON.parse(json);
const host = new URL(url).hostname;
const r = engine.getCosmeticsFilters({ url, hostname: host, domain: host, classes, ids, hrefs, getBaseRules: true, getInjectionRules: false, getExtendedRules: false, getRulesFromHostname: true, getRulesFromDOM: true });
process.stdout.write(r.styles);
