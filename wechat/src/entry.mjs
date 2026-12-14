import './compat.mjs';
import { WechatGame } from './game.mjs';
import bank from '../../web/puzzles.json' with { type: 'json' };

new WechatGame(wx, bank).start();
