import './ui/style.css';
import { ChristmasGame } from './ChristmasGame';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiLayer = document.getElementById('ui-layer') as HTMLElement;

new ChristmasGame(canvas, uiLayer);
