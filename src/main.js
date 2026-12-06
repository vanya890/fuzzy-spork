import Phaser from "phaser";
import { SpaceShooterScene } from "./game/SpaceShooterScene.js";
import "./style.css";

const config = {
  type: Phaser.AUTO,
  parent: "game-container",
  width: 960,
  height: 640,
  backgroundColor: "#050914",
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  render: {
    antialias: true,
    pixelArt: false,
    roundPixels: true
  },
  scene: [SpaceShooterScene]
};

new Phaser.Game(config);
