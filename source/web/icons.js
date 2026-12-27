// Original line icons in a common 24-unit viewBox.
const glyphs={
 relief:'M2 8l10-5 10 5-10 5z M2 12l10 5 10-5M2 16l10 5 10-5',
 map:'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2z M9 3v15M15 6v15',
 route:'M6 20c-5 0-5-8 0-8h12c5 0 5-8 0-8h-2 M15 2l-3 2 3 3 M6 17a3 3 0 1 0 .1 0',
 npc:'M12 3a4 4 0 1 0 .1 0 M4 21v-2a8 6 0 0 1 16 0v2M7 15l5 5 5-5',
 people:'M9 3a4 4 0 1 0 .1 0M2 20v-2a7 5 0 0 1 14 0v2M16 4a3 3 0 0 1 0 6M18 14q5 1 4 6',
 play:'M9 7l8 5-8 5z M3 3h18v18H3z',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 stats:'M3 20v-7h4v7zM10 20V4h4v16zM17 20V9h4v11z',
 save:'M5 21a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l4 4h6q1 0 1 2v10q0 2-2 2zM8 14h8m-4-4v8',
 search:'M10 3a7 7 0 1 0 .1 0M15 15l6 6',
 sliders:'M3 6h7m4 0h7M3 12h12m4 0h2M3 18h2m4 0h12M12 4a2 2 0 1 0 .1 0M17 10a2 2 0 1 0 .1 0M7 16a2 2 0 1 0 .1 0',
 home:'M12 2l9 10-9 10L3 12z M12 6v12 M8 12h8',
 globe:'M12 2a10 10 0 1 0 .1 0 M2 12h20M12 2q-9 10 0 20 9-10 0-20',
 sun:'M12 1V4M12 20V23M1 12H4M20 12H23M4.2 4.2L6.3 6.3M17.7 17.7L19.8 19.8M19.8 4.2L17.7 6.3M6.3 17.7L4.2 19.8M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12Z',
 moon:'M20 15A9.5 9.5 0 0 1 9 3A9.5 9.5 0 1 0 20 15zM17 4v5m-2.5-2.5h5',
 tree:'M12 2l-1 20m-1-6L2 8m11 6l9-8M11 10L6 4m7 5l4-6M6 21q6-4 12 0',
 table:'M12 2a10 10 0 1 0 .1 0M12 6a6 6 0 1 0 .1 0M12 2v4m0 12v4M2 12h4m12 0h4',
 plus:'M12 4v16M4 12h16',minus:'M4 12h16',axis:'M12 4a8 8 0 1 0 .1 0 M12 9a3 3 0 1 0 .1 0 M12 1v5m0 12v5M1 12h5m12 0h5',
 focus:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6M12 9l3 3-3 3-3-3z',
 left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7',
 close:'M5 5l14 14M19 5L5 19',check:'M4 12l5 5 11-11',skip:'M5 4l11 8-11 8zM19 4v16',
 next:'M3 12h18m-6-6 6 6-6 6',back:'M21 12H3m6-6-6 6 6 6',
 pin:'M12 22Q4 14 4 10a8 8 0 0 1 16 0q0 4-8 12z M12 7a3 3 0 1 0 .1 0',
 star:'M12 2l2.6 7.1 7.4.5-5.8 4.6 1.9 7.3-6.1-4.2-6.1 4.2 1.9-7.3L2 9.6l7.4-.5z',
 arrow:'M20 3L3 10l8 3 3 8z',cross:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
 grace:'M12 1Q17 7 13 12T12 19Q6 14 10 9T12 1M4 10Q2 17 12 21Q22 17 20 10M2 18Q12 24 22 18',
 boss:'M4 3l4 1 12 15-2 2L4 6zM13 19l7-6M20 3l-4 1-3 4M9 12l-5 7 2 2 5-6M4 13l7 6',
 sword:'M21 3l-1 5L9 18l-3-3L16 4zM4 12l8 8m-5-3-5 5',
 gem:'M3 9l4-5h10l4 5-9 12zM3 9h18M7 4l5 17 5-17',
 bag:'M5 8h14l2 13H3zM9 10V6q0-6 6 0v4',
 chest:'M3 10q0-6 5-6h8q5 0 5 6v10H3z M3 11h18M7 5v15M17 5v15M11 11v3h2v-3',
 magic:'M12 2l2 7 7 3-7 2-2 8-2-8-7-2 7-3zM5 3v4M3 5h4M19 17v4m-2-2h4',
 key:'M8 3a5 5 0 1 0 .1 0M12 12l9 9m-2-2 3-3m-7-1 2-2',
 gear:'M8 4l4-2 4 2 1 3 4 1 1 4-2 4-3 1-1 3-4 2-4-2-1-3-4-1-1-4 2-4 3-1z M12 8a4 4 0 1 0 .1 0',
 flag:'M5 22V3q3-2 7 0t8 0v10q-4 2-8 0t-7 0',
 list:'M8 6h13M8 12h13M8 18h13M3 6h1m-1 6h1m-1 6h1',
 eye:'M2 12Q12-3 22 12 12 27 2 12zM12 9a3 3 0 1 0 .1 0',
 help:'M12 2a10 10 0 1 0 .1 0 M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3v.1',
 alert:'M12 2L22 20H2zM12 8v5m0 3v.3',
 clock:'M12 2a10 10 0 1 0 .1 0M12 6v6l4 3',
 open:'M13 4h7v7M20 4l-9 9M9 6H4v14h14v-5',
 reload:'M4 10a8 8 0 1 1 1 7 M4 4v6h6',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
 pause:'M7 4v16m10-16v16'
};
function icon(name,sz=18){
 return '<svg aria-hidden="true" class="ico" viewBox="0 0 24 24" width="'+sz+'" height="'+sz+'" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+(glyphs[name]||glyphs.home)+'"/></svg>';
}
const kinds={
 story_and_quests:['主线与支线','npc','#9cddc9'],optional_graces:['赐福','grace','#f0cb7b'],optional_bosses:['首领与精英','boss','#ff9a7e'],
 sacred_growth:['成长与庇佑','cross','#ffe69c'],weapons_armor_talismans:['武器与装备','sword','#c2daec'],spells_ashes_tears:['魔法与战技','magic','#bfc1ff'],
 bells_cookbooks_keys:['关键道具','key','#f1c36d'],upgrade_stones:['锻造石与铃兰','gem','#9bd5ff'],consumables_materials_runes:['材料与消耗品','chest','#d6d2bf'],
 trade:['商人','bag','#ddbc89'],mechanism:['机关通路','gear','#d1e5c4'],enemy:['敌人掉落','flag','#d7a6a0']
};
const layers=[['交界地','globe'],['地下世界','moon'],['幽影之地','tree'],['圆桌厅堂','table']];
