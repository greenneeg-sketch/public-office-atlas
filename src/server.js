import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { isDate, officeholdersOn } from './catalog.js';
import { createPeopleApi } from './people-api.js';

const json = 'application/json; charset=utf-8';
const staticFiles = new Map([
  ['/', { path: '../index.html', type: 'text/html; charset=utf-8' }],
  ['/news/', { path: '../news/index.html', type: 'text/html; charset=utf-8' }],
  ['/news/news.css', { path: '../news/news.css', type: 'text/css; charset=utf-8' }],
  ['/news/news.js', { path: '../news/news.js', type: 'text/javascript; charset=utf-8' }],
  ['/updates/', { path: '../updates/index.html', type: 'text/html; charset=utf-8' }],
  ['/updates/updates.css', { path: '../updates/updates.css', type: 'text/css; charset=utf-8' }],
  ['/updates/updates.js', { path: '../updates/updates.js', type: 'text/javascript; charset=utf-8' }],
  ['/news/map.jpg', { path: '../news/map.jpg', type: 'image/jpeg' }],
  ['/data/press-headlines.json', { path: '../data/press-headlines.json', type: json }],
  ['/src/news-articles.js', { path: './news-articles.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/headline-match.js', { path: './headline-match.js', type: 'text/javascript; charset=utf-8' }],
  ['/prototype.html', { path: '../prototype.html', type: 'text/html; charset=utf-8' }],
  ['/classic.html', { path: '../classic.html', type: 'text/html; charset=utf-8' }],
  ['/data/assembly-members.json', { path: '../data/assembly-members.json', type: json }],
  ['/data/district-map.json', { path: '../data/district-map.json', type: json }],
  ['/data/catalog.json', { path: '../data/catalog.json', type: json }],
  ['/assets/favicon.png', { path: '../assets/favicon.png', type: 'image/png' }],
  ['/assets/share.jpg', { path: '../assets/share.jpg', type: 'image/jpeg' }],
  ['/assets/sejong-ground.webp', { path: '../assets/sejong-ground.webp', type: 'image/webp' }],
  ['/assets/gov-surfaces.webp', { path: '../assets/gov-surfaces.webp', type: 'image/webp' }],
  ['/assets/sejong-shade.webp', { path: '../assets/sejong-shade.webp', type: 'image/webp' }],
  ['/assets/gwacheon-shade.webp', { path: '../assets/gwacheon-shade.webp', type: 'image/webp' }],
  ['/assets/statues.webp', { path: '../assets/statues.webp', type: 'image/webp' }],
  ['/assets/seoul-shade.webp', { path: '../assets/seoul-shade.webp', type: 'image/webp' }],
  ['/assets/sejong-mid.webp', { path: '../assets/sejong-mid.webp', type: 'image/webp' }],
  ['/assets/sejong-far.webp', { path: '../assets/sejong-far.webp', type: 'image/webp' }],
  ['/assets/gwacheon-ground.webp', { path: '../assets/gwacheon-ground.webp', type: 'image/webp' }],
  ['/assets/gwacheon-far.webp', { path: '../assets/gwacheon-far.webp', type: 'image/webp' }],
  ['/assets/gwacheon-plan.json', { path: '../assets/gwacheon-plan.json', type: 'application/json; charset=utf-8' }],
  ['/assets/seoul-ground.webp', { path: '../assets/seoul-ground.webp', type: 'image/webp' }],
  ['/assets/seoul-far.webp', { path: '../assets/seoul-far.webp', type: 'image/webp' }],
  ['/assets/seoul-plan.json', { path: '../assets/seoul-plan.json', type: 'application/json; charset=utf-8' }],
  ['/assets/sejong-plan.json', { path: '../assets/sejong-plan.json', type: 'application/json; charset=utf-8' }],
  ['/assets/moon.webp', { path: '../assets/moon.webp', type: 'image/webp' }],
  ['/assets/sky-surfaces.webp', { path: '../assets/sky-surfaces.webp', type: 'image/webp' }],
  ['/assets/sky-rooms.webp', { path: '../assets/sky-rooms.webp', type: 'image/webp' }],
  ['/assets/suite-footage-winter.webp', { path: '../assets/suite-footage-winter.webp', type: 'image/webp' }],
  ['/assets/suite-footage.webp', { path: '../assets/suite-footage.webp', type: 'image/webp' }],
  ['/assets/studio-footage.webp', { path: '../assets/studio-footage.webp', type: 'image/webp' }],
  ['/assets/building-footage-winter.webp', { path: '../assets/building-footage-winter.webp', type: 'image/webp' }],
  ['/assets/building-footage.webp', { path: '../assets/building-footage.webp', type: 'image/webp' }],
  ['/assets/relay-footage-winter.webp', { path: '../assets/relay-footage-winter.webp', type: 'image/webp' }],
  ['/assets/relay-footage.webp', { path: '../assets/relay-footage.webp', type: 'image/webp' }],
  ['/assets/sea-waves.webp', { path: '../assets/sea-waves.webp', type: 'image/webp' }],
  ['/assets/icon.svg', { path: '../assets/icon.svg', type: 'image/svg+xml' }],
  ['/assets/flags/national-assembly.svg', { path: '../assets/flags/national-assembly.svg', type: 'image/svg+xml' }],
  ['/assets/flags/korean-courts.svg', { path: '../assets/flags/korean-courts.svg', type: 'image/svg+xml' }],
  ['/assets/flags/constitutional-court.svg', { path: '../assets/flags/constitutional-court.svg', type: 'image/svg+xml' }],
  ['/assets/sbs-signature.svg', { path: '../assets/sbs-signature.svg', type: 'image/svg+xml' }],
  ['/assets/flags/prosecution-service.svg', { path: '../assets/flags/prosecution-service.svg', type: 'image/svg+xml' }],
  ['/assets/flags/police-eagle.svg', { path: '../assets/flags/police-eagle.svg', type: 'image/svg+xml' }],
  ['/assets/flags/presidential-standard.svg', { path: '../assets/flags/presidential-standard.svg', type: 'image/svg+xml' }],
  ['/assets/materials/police-pavement.jpg', { path: '../assets/materials/police-pavement.jpg', type: 'image/jpeg' }],
  ['/assets/materials/prosecution-granite.jpg', { path: '../assets/materials/prosecution-granite.jpg', type: 'image/jpeg' }],
  ['/assets/materials/constitutional-stone.jpg', { path: '../assets/materials/constitutional-stone.jpg', type: 'image/jpeg' }],
  ['/assets/models/sea-bridges-far.glb', { path: '../assets/models/sea-bridges-far.glb', type: 'model/gltf-binary' }],
  ['/assets/models/bridge-gwangan.glb', { path: '../assets/models/bridge-gwangan.glb', type: 'model/gltf-binary' }],
  ['/assets/models/bridge-golden.glb', { path: '../assets/models/bridge-golden.glb', type: 'model/gltf-binary' }],
  ['/assets/models/bridge-tower.glb', { path: '../assets/models/bridge-tower.glb', type: 'model/gltf-binary' }],
  ['/assets/models/bridge-harbour.glb', { path: '../assets/models/bridge-harbour.glb', type: 'model/gltf-binary' }],
  ['/assets/models/bluehouse.glb', { path: '../assets/models/bluehouse.glb', type: 'model/gltf-binary' }],
  ['/assets/models/whitehouse.glb', { path: '../assets/models/whitehouse.glb', type: 'model/gltf-binary' }],
  ['/assets/models/assembly.glb', { path: '../assets/models/assembly.glb', type: 'model/gltf-binary' }],
  ['/assets/models/supreme.glb', { path: '../assets/models/supreme.glb', type: 'model/gltf-binary' }],
  ['/assets/models/constitutional.glb', { path: '../assets/models/constitutional.glb', type: 'model/gltf-binary' }],
  ['/assets/models/police.glb', { path: '../assets/models/police.glb', type: 'model/gltf-binary' }],
  ['/assets/models/prosecution.glb', { path: '../assets/models/prosecution.glb', type: 'model/gltf-binary' }],
  ['/assets/models/nkcabinet.glb', { path: '../assets/models/nkcabinet.glb', type: 'model/gltf-binary' }],
  ['/assets/models/rushmore.glb', { path: '../assets/models/rushmore.glb', type: 'model/gltf-binary' }],
  ['/assets/models/shore.glb', { path: '../assets/models/shore.glb', type: 'model/gltf-binary' }],
  ['/assets/models/riverside.glb', { path: '../assets/models/riverside.glb', type: 'model/gltf-binary' }],
  ['/assets/models/ground.glb', { path: '../assets/models/ground.glb', type: 'model/gltf-binary' }],
  ['/assets/models/ground-extras.glb', { path: '../assets/models/ground-extras.glb', type: 'model/gltf-binary' }],
  ['/assets/models/ground-warm.glb', { path: '../assets/models/ground-warm.glb', type: 'model/gltf-binary' }],
  ['/assets/models/park.glb', { path: '../assets/models/park.glb', type: 'model/gltf-binary' }],
  ['/assets/models/entrances.glb', { path: '../assets/models/entrances.glb', type: 'model/gltf-binary' }],
  ['/assets/models/christmas.glb', { path: '../assets/models/christmas.glb', type: 'model/gltf-binary' }],
  ['/assets/models/winter.glb', { path: '../assets/models/winter.glb', type: 'model/gltf-binary' }],
  ['/assets/models/street.glb', { path: '../assets/models/street.glb', type: 'model/gltf-binary' }],
  ['/assets/models/props.glb', { path: '../assets/models/props.glb', type: 'model/gltf-binary' }],
  ['/assets/models/island_turtle.glb', { path: '../assets/models/island_turtle.glb', type: 'model/gltf-binary' }],
  ['/assets/models/duel.glb', { path: '../assets/models/duel.glb', type: 'model/gltf-binary' }],
  ['/assets/models/aircraft.glb', { path: '../assets/models/aircraft.glb', type: 'model/gltf-binary' }],
  ['/assets/models/mountains.glb', { path: '../assets/models/mountains.glb', type: 'model/gltf-binary' }],
  ['/assets/models/trees.glb', { path: '../assets/models/trees.glb', type: 'model/gltf-binary' }],
  ['/assets/models/bridges.glb', { path: '../assets/models/bridges.glb', type: 'model/gltf-binary' }],
  ['/assets/models/kaiju.glb', { path: '../assets/models/kaiju.glb', type: 'model/gltf-binary' }],
  ['/assets/models/robot.glb', { path: '../assets/models/robot.glb', type: 'model/gltf-binary' }],
  ['/assets/models/dragon.glb', { path: '../assets/models/dragon.glb', type: 'model/gltf-binary' }],
  ['/assets/models/press-van.glb', { path: '../assets/models/press-van.glb', type: 'model/gltf-binary' }],
  ['/assets/models/stair-editor.glb', { path: '../assets/models/stair-editor.glb', type: 'model/gltf-binary' }],
  ['/assets/models/field-editor.glb', { path: '../assets/models/field-editor.glb', type: 'model/gltf-binary' }],
  ['/assets/models/press-van-jet.glb', { path: '../assets/models/press-van-jet.glb', type: 'model/gltf-binary' }],
  ['/assets/models/press-drone.glb', { path: '../assets/models/press-drone.glb', type: 'model/gltf-binary' }],
  ['/assets/models/press-van-sub.glb', { path: '../assets/models/press-van-sub.glb', type: 'model/gltf-binary' }],
  ['/assets/models/sky-island.glb', { path: '../assets/models/sky-island.glb', type: 'model/gltf-binary' }],
  ['/assets/models/sejong-island.glb', { path: '../assets/models/sejong-island.glb', type: 'model/gltf-binary' }],
  ['/assets/models/gov-trees.glb', { path: '../assets/models/gov-trees.glb', type: 'model/gltf-binary' }],
  ['/assets/models/gwacheon-far.glb', { path: '../assets/models/gwacheon-far.glb', type: 'model/gltf-binary' }],
  ['/assets/models/gwacheon-island.glb', { path: '../assets/models/gwacheon-island.glb', type: 'model/gltf-binary' }],
  ['/assets/models/seoul-far.glb', { path: '../assets/models/seoul-far.glb', type: 'model/gltf-binary' }],
  ['/assets/models/statues.glb', { path: '../assets/models/statues.glb', type: 'model/gltf-binary' }],
  ['/assets/models/seoul-island.glb', { path: '../assets/models/seoul-island.glb', type: 'model/gltf-binary' }],
  ['/assets/models/sejong-far.glb', { path: '../assets/models/sejong-far.glb', type: 'model/gltf-binary' }],
  ['/assets/models/sky-far.glb', { path: '../assets/models/sky-far.glb', type: 'model/gltf-binary' }],
  ['/assets/models/sky-studio.glb', { path: '../assets/models/sky-studio.glb', type: 'model/gltf-binary' }],
  ['/assets/models/giant-gear.glb', { path: '../assets/models/giant-gear.glb', type: 'model/gltf-binary' }],
  ['/assets/models/rides.glb', { path: '../assets/models/rides.glb', type: 'model/gltf-binary' }],
  ['/assets/models/sky-heli.glb', { path: '../assets/models/sky-heli.glb', type: 'model/gltf-binary' }],
  ['/src/sky-clouds.js', { path: './sky-clouds.js', type: 'text/javascript; charset=utf-8' }],
  ['/assets/sky-clouds.webp', { path: '../assets/sky-clouds.webp', type: 'image/webp' }],
  ['/src/sky-suites.js', { path: './sky-suites.js', type: 'text/javascript; charset=utf-8' }],
  ['/assets/models/sky-suite.glb', { path: '../assets/models/sky-suite.glb', type: 'model/gltf-binary' }],
  ['/assets/models/sky-fine.glb', { path: '../assets/models/sky-fine.glb', type: 'model/gltf-binary' }],
  ['/assets/models/sky-lobby.glb', { path: '../assets/models/sky-lobby.glb', type: 'model/gltf-binary' }],
  ['/assets/models/undersea.glb', { path: '../assets/models/undersea.glb', type: 'model/gltf-binary' }],
  ['/assets/models/reporters.glb', { path: '../assets/models/reporters.glb', type: 'model/gltf-binary' }],
  ['/assets/models/turtleship.glb', { path: '../assets/models/turtleship.glb', type: 'model/gltf-binary' }],
  ['/assets/models/raider.glb', { path: '../assets/models/raider.glb', type: 'model/gltf-binary' }],
  ['/assets/models/santa.glb', { path: '../assets/models/santa.glb', type: 'model/gltf-binary' }],
  ['/assets/models/billboard.glb', { path: '../assets/models/billboard.glb', type: 'model/gltf-binary' }],
  ['/assets/models/bosingak.glb', { path: '../assets/models/bosingak.glb', type: 'model/gltf-binary' }],
  ['/src/new-year-show.js', { path: './new-year-show.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/new-year.js', { path: './new-year.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/fireworks.js', { path: './fireworks.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/santa-route.js', { path: './santa-route.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/santa-sleigh.js', { path: './santa-sleigh.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/map-sound.js', { path: './map-sound.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/sound-score.js', { path: './sound-score.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/seasons.js', { path: './seasons.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/christmas.js', { path: './christmas.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/surface-light.js', { path: './surface-light.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/map-ground.js', { path: './map-ground.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/load-order.js', { path: './load-order.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/map-park.js', { path: './map-park.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/figures.js', { path: './figures.js', type: 'text/javascript; charset=utf-8' }],
  ['/manifest.json', { path: '../manifest.json', type: 'application/manifest+json; charset=utf-8' }],
  ['/src/kaiju-fire.js', { path: './kaiju-fire.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/joystick.js', { path: './joystick.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/film-lens.js', { path: './film-lens.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/film-focus.js', { path: './film-focus.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/film-tape.js', { path: './film-tape.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/film-mode.js', { path: './film-mode.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/drone-photo.js', { path: './drone-photo.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/map-drone.js', { path: './map-drone.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/street-survey.js', { path: './street-survey.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/street-ground.js', { path: './street-ground.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/street-motion.js', { path: './street-motion.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/street-play.js', { path: './street-play.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/leap.js', { path: './leap.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/leap-gear.js', { path: './leap-gear.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/portal-motion.js', { path: './portal-motion.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/magic-portal.js', { path: './magic-portal.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/heli-motion.js', { path: './heli-motion.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/giant-motion.js', { path: './giant-motion.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/giant-gear.js', { path: './giant-gear.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/ride-plan.js', { path: './ride-plan.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/ride-motion.js', { path: './ride-motion.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/ride-pose.js', { path: './ride-pose.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/rides.js', { path: './rides.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/sky-heli.js', { path: './sky-heli.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/van-motion.js', { path: './van-motion.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/knock-about.js', { path: './knock-about.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/van-world.js', { path: './van-world.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/van-wreck.js', { path: './van-wreck.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/van-sub.js', { path: './van-sub.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/deep-sea.js', { path: './deep-sea.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/sky-plan.js', { path: './sky-plan.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/sky-studio.js', { path: './sky-studio.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/bridge-plan.js', { path: './bridge-plan.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/sea-bridges.js', { path: './sea-bridges.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/gov-plan.js', { path: './gov-plan.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/gov-island.js', { path: './gov-island.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/sky-island.js', { path: './sky-island.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/undersea.js', { path: './undersea.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/van-jet.js', { path: './van-jet.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/press-drones.js', { path: './press-drones.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/wing-motion.js', { path: './wing-motion.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/hologram-plan.js', { path: './hologram-plan.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/hologram-show.js', { path: './hologram-show.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/screen-paint.js', { path: './screen-paint.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/suite-show.js', { path: './suite-show.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/interpret-plan.js', { path: './interpret-plan.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/control-plan.js', { path: './control-plan.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/relay-plan.js', { path: './relay-plan.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/live-panels.js', { path: './live-panels.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/control-room.js', { path: './control-room.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/drone-relay.js', { path: './drone-relay.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/edit-plan.js', { path: './edit-plan.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/crew-pose.js', { path: './crew-pose.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/press-figure.js', { path: './press-figure.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/press-crew.js', { path: './press-crew.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/edit-desk.js', { path: './edit-desk.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/stair-editor.js', { path: './stair-editor.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/field-editor.js', { path: './field-editor.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/extend.js', { path: './extend.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/field-edit-plan.js', { path: './field-edit-plan.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/boat-motion.js', { path: './boat-motion.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/sea-battle.js', { path: './sea-battle.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/ship-battle.js', { path: './ship-battle.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/boat-spray.js', { path: './boat-spray.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/live-view.js', { path: './live-view.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/light-view.js', { path: './light-view.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/frame-pace.js', { path: './frame-pace.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/live-billboard.js', { path: './live-billboard.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/waterways.js', { path: './waterways.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/river-cruise.js', { path: './river-cruise.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/hangang.js', { path: './hangang.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/blue-dragon.js', { path: './blue-dragon.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/map-environment.js', { path: './map-environment.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/map-rushmore.js', { path: './map-rushmore.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/map-labels.js', { path: './map-labels.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/map-island.js', { path: './map-island.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/island-turtle.js', { path: './island-turtle.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/map-flags.js', { path: './map-flags.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/polyhaven-texture.js', { path: './polyhaven-texture.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/search-words.js', { path: './search-words.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/atlas-link.js', { path: './atlas-link.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/seoul-weather.js', { path: './seoul-weather.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/rooftop-duel.js', { path: './rooftop-duel.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/atlas.css', { path: './atlas.css', type: 'text/css; charset=utf-8' }],
  ['/src/update-check.css', { path: './update-check.css', type: 'text/css; charset=utf-8' }],
  ['/src/update-check.js', { path: './update-check.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/update-progress.js', { path: './update-progress.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/visit-count.js', { path: './visit-count.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/santa-season.js', { path: './santa-season.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/sky-now.js', { path: './sky-now.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/assembly-members.js', { path: './assembly-members.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/catalog.js', { path: './catalog.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/agency-guides.js', { path: './agency-guides.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/people-api.js', { path: './people-api.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/research-desk.js', { path: './research-desk.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/editing-record.js', { path: './editing-record.js', type: 'text/javascript; charset=utf-8' }]
]);
for (const file of staticFiles.values()) {
  file.body = await readFile(new URL(file.path, import.meta.url));
}
const catalog = JSON.parse(staticFiles.get('/data/catalog.json').body);
const roster = JSON.parse(staticFiles.get('/data/assembly-members.json').body);
for (const person of catalog.people) {
  const asset = person.photo?.asset;
  if (!asset || !/^\.\/assets\/(?:officials\/)?[a-z0-9-]+\.(jpg|png)$/.test(asset)) continue;
  staticFiles.set(asset.slice(1), {
    type: asset.endsWith('.png') ? 'image/png' : 'image/jpeg',
    body: await readFile(new URL('.' + asset, import.meta.url))
  });
}
const portraitSheets = new Set(roster.members.map(member => member.portrait?.asset).filter(Boolean));
for (const asset of portraitSheets) {
  if (!/^\.\/assets\/assembly\/portraits-\d+\.jpg$/.test(asset)) continue;
  staticFiles.set(asset.slice(1), {
    type: 'image/jpeg',
    body: await readFile(new URL('.' + asset, import.meta.url))
  });
}
for (const { photoUrl } of roster.members) {
  if (!/^\.\/assets\/assembly\/official\/[mp]\d+\.jpg$/.test(photoUrl ?? '')) continue;
  staticFiles.set(photoUrl.slice(1), {
    type: 'image/jpeg',
    body: await readFile(new URL('.' + photoUrl, import.meta.url))
  });
}

function send(response, status, type, body) {
  response.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' });
  response.end(body);
}

let peopleApi;
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (request.method !== 'GET') {
    return send(response, 405, json, JSON.stringify({ error: 'GET 요청만 지원합니다.' }));
  }
  const file = staticFiles.get(url.pathname);
  if (file) return send(response, 200, file.type, file.body);
  if (url.pathname === '/api/v1/people') {
    const query = Object.fromEntries(['q', 'id', 'date', 'page', 'limit']
      .filter(key => url.searchParams.has(key)).map(key => [key, url.searchParams.get(key)]));
    try {
      return send(response, 200, json, JSON.stringify(peopleApi.search(query)));
    } catch (error) {
      const status = error instanceof RangeError ? 400 : 500;
      const code = status === 400 ? 'invalid_query' : 'internal_error';
      const message = status === 400 ? error.message : '인물 조회 중 오류가 발생했습니다.';
      if (status === 500) console.error(error);
      return send(response, status, json, JSON.stringify({ error: { code, message } }));
    }
  }
  if (url.pathname === '/api/officeholders') {
    const requestedDate = url.searchParams.get('date');
    const date = requestedDate || catalog.asOf;
    if (!isDate(date)) {
      return send(response, 400, json, JSON.stringify({ error: '조회 날짜를 확인해 주세요.' }));
    }
    return send(response, 200, json, JSON.stringify({
      date,
      demo: catalog.demo,
      asOf: catalog.asOf,
      organizations: catalog.organizations.filter(org => !requestedDate || !org.structureFrom || org.structureFrom <= date),
      offices: officeholdersOn(catalog, date, !requestedDate)
    }));
  }
  send(response, 404, json, JSON.stringify({ error: '페이지를 찾을 수 없습니다.' }));
});

server.listen(process.env.PORT ?? 3000, '127.0.0.1', () => {
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  peopleApi = createPeopleApi(catalog, roster, base);
  console.log('공직 인물 지도 — ' + base);
});
