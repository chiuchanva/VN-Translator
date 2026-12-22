import {localizationEngine} from './parsers/localization.js';
import {unmaskTagsInText} from '../aio/parsers/txt.js';
import {PH_TEST_RE,OLD_PH_TEST_RE} from '../aio/parsers/masking.js';
import {readPo} from './parsers/po.js';
import {readSceneLine} from './parsers/scene.js';
export const godotEngine = localizationEngine('godot','Godot (.tscn, .tres, .po, .csv, .json)',['.tscn', '.tres', '.po', '.csv', '.tsv', '.json'],unmaskTagsInText,PH_TEST_RE,OLD_PH_TEST_RE,{readPo,lineReaders:{tscn:readSceneLine,tres:readSceneLine}});
