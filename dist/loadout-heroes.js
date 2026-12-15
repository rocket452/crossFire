import {installVolt} from './loadout-volt.js?v=r349x';
import {installKage} from './loadout-kage.js?v=r349x';
import {installLux} from './loadout-lux.js?v=ultimate-cooldown-match-1';
// Installs a hero's City Liberation Loadout effects (variants and passives) on the run's LoadoutCombat.
export const LOADOUT_INSTALLERS=Object.freeze({volt:installVolt,ninja:installKage,lux:installLux});
export function installLoadout(combat,heroId,hero){const install=LOADOUT_INSTALLERS[heroId];if(!install)throw Error('No loadout for hero '+heroId);return install(combat,hero);}
