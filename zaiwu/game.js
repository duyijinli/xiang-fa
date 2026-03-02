// ==================== 债务地牢 - 核心游戏逻辑 ====================

// 游戏配置
const CONFIG = {
    MAP_WIDTH: 12,
    MAP_HEIGHT: 10,
    INITIAL_GOLD: 100,
    INITIAL_ATTACK: 10,
    INTEREST_RATE: 0.05,
    INTEREST_TURNS: 10,
    BOSS_FLOOR: 5
};

// 游戏状态
let gameState = {
    floor: 1,
    turn: 0,
    nextInterestTurn: CONFIG.INTEREST_TURNS,
    player: {
        x: 1,
        y: 1,
        gold: CONFIG.INITIAL_GOLD,
        maxGold: CONFIG.INITIAL_GOLD,
        attack: CONFIG.INITIAL_ATTACK,
        defense: 0,
        interestInterval: CONFIG.INTEREST_TURNS,
        cursed: false,
        curseDuration: 0
    },
    map: [],
    enemies: [],
    items: [],
    shopItems: [],
    specialRoom: null,
    gameOver: false
};

// 地图符号
const SYMBOLS = {
    FLOOR: '.',
    WALL: '#',
    PLAYER: '@',
    ENEMY: 'E',
    SHOP: '$',
    STAIRS: '>',
    SPECIAL: '?'
};

// 敌人类型
const ENEMY_TYPES = {
    COLLECTOR: {
        name: '讨债鬼',
        symbol: '👹',
        hp: 30,
        attack: 8,
        gold: 15,
        ability: 'debt'
    },
    MISER: {
        name: '守财奴',
        symbol: '💼',
        hp: 40,
        attack: 5,
        gold: 30,
        ability: 'explode'
    },
    SLIME: {
        name: '通胀气球怪',
        symbol: '🎈',
        hp: 25,
        attack: 6,
        gold: 10,
        ability: 'inflation'
    },
    GHOST: {
        name: '破产幽灵',
        symbol: '👻',
        hp: 20,
        attack: 0,
        gold: 20,
        ability: 'percent'
    }
};

// 商店物品
const SHOP_ITEMS = [
    {
        id: 'blood_blade',
        name: '血刃',
        symbol: '🗡️',
        price: 30,
        type: 'weapon',
        description: '攻击+15，每次攻击扣自己2血',
        effect: (player) => {
            player.attack += 15;
            player.bloodBlade = true;
        }
    },
    {
        id: 'debt_armor',
        name: '负债铠甲',
        symbol: '🛡️',
        price: 50,
        type: 'armor',
        description: '防御+30%，利息回合-3',
        effect: (player) => {
            player.defense = Math.min(player.defense + 30, 80);
            player.interestInterval = Math.max(player.interestInterval - 3, 3);
        }
    },
    {
        id: 'bandage',
        name: '止血绷带',
        symbol: '🩹',
        price: 20,
        type: 'consumable',
        description: '回复40血（唯一回血手段）',
        effect: (player) => {
            player.gold += 40;
            player.maxGold = Math.max(player.maxGold, player.gold);
        }
    },
    {
        id: 'loan_contract',
        name: '高利贷契约',
        symbol: '📜',
        price: -50,
        type: 'curse',
        description: '获得50金币，利息变成15%，持续5层',
        effect: (player) => {
            player.gold += 50;
            player.maxGold = Math.max(player.maxGold, player.gold);
            player.cursed = true;
            player.curseDuration = 5;
            player.interestRate = 0.15;
        }
    }
];

// 特殊房间类型
const SPECIAL_ROOMS = {
    GAMBLE: {
        name: '赌局房',
        symbol: '🎰',
        description: '押注当前20%金币，50%翻倍或归零'
    },
    PAWN: {
        name: '当铺',
        symbol: '💎',
        description: '出售装备回血（售价=原价30%）'
    },
    BLOOD_POOL: {
        name: '血池',
        symbol: '🩸',
        description: '持续扣血，但攻击翻倍'
    },
    BANK: {
        name: '银行',
        symbol: '🏦',
        description: '冻结50金币（不计入利息），3层后返还+20%'
    }
};

// ==================== 地图生成 ====================

function generateMap(floor) {
    const width = CONFIG.MAP_WIDTH;
    const height = CONFIG.MAP_HEIGHT;
    const map = [];
    
    // 初始化空地图
    for (let y = 0; y < height; y++) {
        map[y] = [];
        for (let x = 0; x < width; x++) {
            if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
                map[y][x] = 'wall';
            } else {
                map[y][x] = 'floor';
            }
        }
    }
    
    // 添加内部墙壁（随机）
    for (let i = 0; i < 8; i++) {
        const wx = 2 + Math.floor(Math.random() * (width - 4));
        const wy = 2 + Math.floor(Math.random() * (height - 4));
        map[wy][wx] = 'wall';
    }
    
    // 放置玩家
    gameState.player.x = 1;
    gameState.player.y = 1;
    map[1][1] = 'floor';
    
    // 放置楼梯
    let stairsX, stairsY;
    do {
        stairsX = width - 2 - Math.floor(Math.random() * 3);
        stairsY = height - 2 - Math.floor(Math.random() * 3);
    } while (map[stairsY][stairsX] !== 'floor');
    map[stairsY][stairsX] = 'stairs';
    
    // 放置商店
    const shopCount = floor === 1 ? 1 : 2;
    for (let i = 0; i < shopCount; i++) {
        let sx, sy;
        do {
            sx = 2 + Math.floor(Math.random() * (width - 4));
            sy = 2 + Math.floor(Math.random() * (height - 4));
        } while (map[sy][sx] !== 'floor');
        map[sy][sx] = 'shop';
    }
    
    // 特殊房间（第4层强制赌局房）
    if (floor === 4) {
        let spx, spy;
        do {
            spx = 2 + Math.floor(Math.random() * (width - 4));
            spy = 2 + Math.floor(Math.random() * (height - 4));
        } while (map[spy][spx] !== 'floor');
        map[spy][spx] = 'special';
        gameState.specialRoom = { type: 'GAMBLE', x: spx, y: spy };
    } else if (floor > 1 && Math.random() < 0.3) {
        let spx, spy;
        do {
            spx = 2 + Math.floor(Math.random() * (width - 4));
            spy = 2 + Math.floor(Math.random() * (height - 4));
        } while (map[spy][spx] !== 'floor');
        map[spy][spx] = 'special';
        const types = Object.keys(SPECIAL_ROOMS);
        gameState.specialRoom = { type: types[Math.floor(Math.random() * types.length)], x: spx, y: spy };
    }
    
    // 生成敌人
    gameState.enemies = [];
    const enemyCount = 3 + Math.floor(floor * 1.5);
    const enemyTypes = Object.keys(ENEMY_TYPES);
    
    for (let i = 0; i < enemyCount; i++) {
        let ex, ey;
        do {
            ex = 2 + Math.floor(Math.random() * (width - 4));
            ey = 2 + Math.floor(Math.random() * (height - 4));
        } while (map[ey][ex] !== 'floor' || (ex === 1 && ey === 1));
        
        const typeKey = enemyTypes[Math.floor(Math.random() * enemyTypes.length)];
        const type = ENEMY_TYPES[typeKey];
        gameState.enemies.push({
            x: ex,
            y: ey,
            type: typeKey,
            ...type,
            maxHp: type.hp + floor * 5
        });
    }
    
    // Boss层特殊处理
    if (floor === CONFIG.BOSS_FLOOR) {
        // 清空普通敌人，放置Boss
        gameState.enemies = [{
            x: Math.floor(width / 2),
            y: Math.floor(height / 2),
            type: 'BOSS',
            name: '金库守卫',
            symbol: '🐉',
            hp: 200,
            maxHp: 200,
            attack: 15,
            gold: 500,
            phase: 1
        }];
        map[Math.floor(height / 2)][Math.floor(width / 2)] = 'enemy';
    }
    
    // 生成商店物品
    gameState.shopItems = [];
    const itemCount = 3 + Math.floor(Math.random() * 2);
    const shuffled = [...SHOP_ITEMS].sort(() => Math.random() - 0.5);
    for (let i = 0; i < itemCount; i++) {
        gameState.shopItems.push({ ...shuffled[i] });
    }
    
    gameState.map = map;
    renderMap();
    updateUI();
}

// ==================== 渲染 ====================

function renderMap() {
    const mapEl = document.getElementById('map');
    mapEl.innerHTML = '';
    mapEl.style.gridTemplateColumns = `repeat(${CONFIG.MAP_WIDTH}, 40px)`;
    
    for (let y = 0; y < CONFIG.MAP_HEIGHT; y++) {
        for (let x = 0; x < CONFIG.MAP_WIDTH; x++) {
            const cell = document.createElement('div');
            cell.className = 'cell';
            cell.dataset.x = x;
            cell.dataset.y = y;
            
            // 检查是否有敌人
            const enemy = gameState.enemies.find(e => e.x === x && e.y === y);
            // 检查玩家位置
            const isPlayer = gameState.player.x === x && gameState.player.y === y;
            
            if (isPlayer) {
                cell.classList.add('player');
                cell.innerHTML = '<span style="color: #ff4444; font-size: 1.4em; text-shadow: 0 0 10px #ff4444;">🔴</span>';
            } else if (enemy) {
                cell.classList.add('enemy');
                cell.textContent = enemy.symbol;
            } else {
                const tile = gameState.map[y][x];
                cell.classList.add(tile);
                switch (tile) {
                    case 'wall': cell.textContent = ''; break;
                    case 'floor': cell.textContent = ''; break;
                    case 'shop': cell.textContent = '🏪'; break;
                    case 'stairs': cell.textContent = '🌀'; break;
                    case 'special': 
                        const room = gameState.specialRoom;
                        cell.textContent = room ? SPECIAL_ROOMS[room.type].symbol : '?'; 
                        break;
                }
            }
            
            mapEl.appendChild(cell);
        }
    }
}

function updateUI() {
    const player = gameState.player;
    
    // 更新数值显示
    document.getElementById('floor').textContent = gameState.floor;
    document.getElementById('turn').textContent = gameState.turn;
    document.getElementById('nextTax').textContent = Math.max(0, gameState.nextInterestTurn - gameState.turn);
    document.getElementById('attack').textContent = player.attack;
    document.getElementById('defense').textContent = player.defense + '%';
    
    // 更新血条
    const healthFill = document.getElementById('healthFill');
    const healthText = document.getElementById('healthText');
    const healthPercent = (player.gold / player.maxGold) * 100;
    
    healthFill.style.width = healthPercent + '%';
    healthFill.classList.toggle('low', healthPercent < 30);
    healthText.textContent = `${Math.floor(player.gold)} / ${player.maxGold}`;
    
    // 更新状态栏颜色
    const statValues = document.querySelectorAll('.stat-value');
    statValues[0].classList.toggle('health-low', healthPercent < 30);
}

function addLog(message, type = 'system') {
    const log = document.getElementById('log');
    const entry = document.createElement('div');
    entry.className = `log-entry ${type}`;
    entry.textContent = `[${gameState.turn}] ${message}`;
    log.appendChild(entry);
    log.scrollTop = log.scrollHeight;
}

// ==================== 核心游戏逻辑 ====================

function movePlayer(dx, dy) {
    if (gameState.gameOver) return;
    
    const newX = gameState.player.x + dx;
    const newY = gameState.player.y + dy;
    
    // 边界检查
    if (newX < 0 || newX >= CONFIG.MAP_WIDTH || newY < 0 || newY >= CONFIG.MAP_HEIGHT) {
        return;
    }
    
    const tile = gameState.map[newY][newX];
    
    // 墙壁检查
    if (tile === 'wall') {
        return;
    }
    
    // 敌人检查
    const enemy = gameState.enemies.find(e => e.x === newX && e.y === newY);
    if (enemy) {
        combat(enemy);
        endTurn();
        return;
    }
    
    // 移动玩家
    gameState.player.x = newX;
    gameState.player.y = newY;
    
    // 触发特殊地块效果
    if (tile === 'shop') {
        openShop();
    } else if (tile === 'stairs') {
        nextFloor();
        return;
    } else if (tile === 'special') {
        enterSpecialRoom();
        return;
    }
    
    renderMap();
    endTurn();
}

function combat(enemy) {
    const player = gameState.player;
    
    // 玩家攻击
    let damage = player.attack;
    
    // 血刃副作用
    if (player.bloodBlade) {
        player.gold -= 2;
        addLog(`血刃反噬，失去 2 金币`, 'damage');
        checkDeath();
    }
    
    // Boss特殊机制
    if (enemy.type === 'BOSS') {
        const entryFee = Math.floor(player.gold * 0.3);
        player.gold -= entryFee;
        addLog(`进入Boss阶段${enemy.phase}，支付入场费 ${entryFee} 金币！`, 'warning');
        enemy.phase++;
        checkDeath();
    }
    
    enemy.hp -= damage;
    addLog(`你攻击 ${enemy.name}，造成 ${damage} 伤害`, 'damage');
    
    // 浮动伤害数字
    showFloatingNumber(damage, enemy.x, enemy.y, '#ff6666');
    
    if (enemy.hp <= 0) {
        // 敌人死亡
        if (enemy.type === 'MISER') {
            // 守财奴爆炸
            const explodeDamage = Math.floor(player.gold * 0.1);
            player.gold -= explodeDamage;
            addLog(`${enemy.name} 爆炸！你损失 ${explodeDamage} 金币！`, 'damage');
            checkDeath();
        }
        
        player.gold += enemy.gold;
        player.maxGold = Math.max(player.maxGold, player.gold);
        addLog(`击败 ${enemy.name}，获得 ${enemy.gold} 金币`, 'gold');
        
        // 移除敌人
        gameState.enemies = gameState.enemies.filter(e => e !== enemy);
        renderMap();
    } else {
        // 敌人反击
        enemyAttack(enemy);
    }
    
    updateUI();
}

function enemyAttack(enemy) {
    const player = gameState.player;
    let damage = enemy.attack;
    
    // 应用防御
    damage = Math.floor(damage * (100 - player.defense) / 100);
    
    // 特殊能力
    switch (enemy.ability) {
        case 'debt':
            player.debtDebuff = true;
            addLog(`${enemy.name} 给你施加了债务诅咒！下次受伤额外扣10%`, 'warning');
            break;
        case 'percent':
            damage = Math.floor(player.gold * 0.1);
            addLog(`${enemy.name} 无视防御，直接扣除你 ${damage} 金币！`, 'damage');
            break;
    }
    
    // 债务debuff
    if (player.debtDebuff) {
        const extra = Math.floor(damage * 0.1);
        damage += extra;
        player.debtDebuff = false;
        addLog(`债务诅咒触发，额外损失 ${extra} 金币！`, 'damage');
    }
    
    player.gold -= damage;
    addLog(`${enemy.name} 攻击你，造成 ${damage} 伤害`, 'damage');
    
    // 裂纹效果
    updateCrackOverlay();
    
    checkDeath();
}

function endTurn() {
    gameState.turn++;
    
    // 利息系统
    if (gameState.turn >= gameState.nextInterestTurn) {
        applyInterest();
    }
    
    // 敌人移动/通胀气球怪效果
    gameState.enemies.forEach(enemy => {
        if (enemy.ability === 'inflation') {
            // 通胀效果 - 增加商品价格（这里简化处理，增加敌人攻击力）
            enemy.attack += 1;
            addLog(`${enemy.name} 引发了通货膨胀！`, 'warning');
        }
        
        // 简单AI：随机移动
        if (enemy.type !== 'BOSS' && Math.random() < 0.3) {
            const dx = Math.floor(Math.random() * 3) - 1;
            const dy = Math.floor(Math.random() * 3) - 1;
            const newX = enemy.x + dx;
            const newY = enemy.y + dy;
            
            if (gameState.map[newY] && gameState.map[newY][newX] === 'floor' &&
                !(gameState.player.x === newX && gameState.player.y === newY)) {
                enemy.x = newX;
                enemy.y = newY;
            }
        }
    });
    
    // 诅咒倒计时
    if (gameState.player.cursed && gameState.player.curseDuration > 0) {
        gameState.player.curseDuration--;
        if (gameState.player.curseDuration === 0) {
            gameState.player.cursed = false;
            gameState.player.interestRate = CONFIG.INTEREST_RATE;
            addLog('高利贷契约的效果消失了', 'system');
        }
    }
    
    renderMap();
    updateUI();
}

function applyInterest() {
    const player = gameState.player;
    const rate = player.interestRate || CONFIG.INTEREST_RATE;
    const interest = Math.floor(player.gold * rate);
    
    player.gold -= interest;
    addLog(`💸 呼吸税扣除！失去 ${interest} 金币 (${(rate*100).toFixed(0)}%)`, 'damage');
    
    // 显示警告
    const warning = document.getElementById('interestWarning');
    warning.classList.add('active');
    setTimeout(() => warning.classList.remove('active'), 2000);
    
    gameState.nextInterestTurn += player.interestInterval || CONFIG.INTEREST_TURNS;
    
    checkDeath();
    updateUI();
}

function checkDeath() {
    if (gameState.player.gold <= 0) {
        gameState.player.gold = 0;
        gameState.gameOver = true;
        document.getElementById('gameOver').classList.add('active');
        document.getElementById('deathReason').textContent = 
            `你在第 ${gameState.floor} 层破产身亡，存活了 ${gameState.turn} 回合...`;
    }
}

// ==================== 商店系统 ====================

function openShop() {
    const modal = document.getElementById('shopModal');
    const itemsEl = document.getElementById('shopItems');
    itemsEl.innerHTML = '';
    
    gameState.shopItems.forEach((item, index) => {
        const itemEl = document.createElement('div');
        itemEl.className = 'shop-item' + (item.type === 'curse' ? ' cursed' : '');
        itemEl.innerHTML = `
            <div class="item-info">
                <h4>${item.symbol} ${item.name}</h4>
                <p>${item.description}</p>
            </div>
            <div class="item-price ${item.price < 0 ? 'gain' : ''}">
                ${item.price < 0 ? '+' : ''}${Math.abs(item.price)}💰
            </div>
        `;
        itemEl.onclick = () => buyItem(index);
        itemsEl.appendChild(itemEl);
    });
    
    modal.classList.add('active');
}

function closeShop() {
    document.getElementById('shopModal').classList.remove('active');
}

function buyItem(index) {
    const item = gameState.shopItems[index];
    const player = gameState.player;
    
    if (item.price > 0 && player.gold < item.price) {
        addLog('金币不足！', 'warning');
        return;
    }
    
    // 应用价格
    if (item.price > 0) {
        player.gold -= item.price;
        addLog(`花费 ${item.price} 金币购买 ${item.name}`, 'shop');
    } else {
        player.gold += Math.abs(item.price);
        addLog(`签订 ${item.name}，获得 ${Math.abs(item.price)} 金币`, 'warning');
    }
    
    // 应用效果
    item.effect(player);
    
    // 移除物品
    gameState.shopItems.splice(index, 1);
    
    player.maxGold = Math.max(player.maxGold, player.gold);
    updateUI();
    closeShop();
    addLog(`${item.name} 已生效！`, 'heal');
    
    checkDeath();
}

// ==================== 特殊房间 ====================

function enterSpecialRoom() {
    const room = gameState.specialRoom;
    if (!room) return;
    
    const modal = document.getElementById('specialModal');
    const title = document.getElementById('specialTitle');
    const content = document.getElementById('specialContent');
    const actions = document.getElementById('specialActions');
    
    const roomData = SPECIAL_ROOMS[room.type];
    title.textContent = roomData.symbol + ' ' + roomData.name;
    
    content.innerHTML = `<p>${roomData.description}</p>`;
    actions.innerHTML = '';
    
    switch (room.type) {
        case 'GAMBLE':
            content.innerHTML += `
                <div class="room-info">
                    当前金币: ${gameState.player.gold}<br>
                    押注金额: ${Math.floor(gameState.player.gold * 0.2)}
                </div>
            `;
            actions.innerHTML = `
                <button class="btn" onclick="gamble()">🎲 下注</button>
                <button class="modal-close" onclick="closeSpecialRoom()">离开</button>
            `;
            break;
            
        case 'BLOOD_POOL':
            content.innerHTML += `
                <div class="room-info">
                    每回合扣 5 金币，攻击力翻倍<br>
                    当前攻击力: ${gameState.player.attack}
                </div>
            `;
            actions.innerHTML = `
                <button class="btn" onclick="enterBloodPool()">🩸 进入血池</button>
                <button class="modal-close" onclick="closeSpecialRoom()">离开</button>
            `;
            break;
            
        case 'BANK':
            content.innerHTML += `
                <div class="room-info">
                    冻结 50 金币，3层后返还 60 金币<br>
                    冻结的金币不计入利息计算
                </div>
            `;
            actions.innerHTML = `
                <button class="btn" onclick="useBank()">🏦 存款</button>
                <button class="modal-close" onclick="closeSpecialRoom()">离开</button>
            `;
            break;
            
        default:
            actions.innerHTML = `<button class="modal-close" onclick="closeSpecialRoom()">离开</button>`;
    }
    
    modal.classList.add('active');
}

function closeSpecialRoom() {
    document.getElementById('specialModal').classList.remove('active');
}

function gamble() {
    const player = gameState.player;
    const bet = Math.floor(player.gold * 0.2);
    
    if (bet <= 0) {
        addLog('金币不足，无法下注！', 'warning');
        return;
    }
    
    player.gold -= bet;
    
    const win = Math.random() < 0.5;
    if (win) {
        player.gold += bet * 2;
        addLog(`🎉 赌局胜利！获得 ${bet * 2} 金币！`, 'gold');
    } else {
        addLog(`💸 赌局失败！失去 ${bet} 金币...`, 'damage');
    }
    
    player.maxGold = Math.max(player.maxGold, player.gold);
    updateUI();
    checkDeath();
    closeSpecialRoom();
}

function enterBloodPool() {
    const player = gameState.player;
    player.bloodPoolActive = true;
    player.attack *= 2;
    player.gold -= 5;
    
    addLog('进入血池！攻击力翻倍，但每回合损失 5 金币', 'warning');
    updateUI();
    checkDeath();
    closeSpecialRoom();
}

function useBank() {
    const player = gameState.player;
    if (player.gold < 50) {
        addLog('金币不足 50，无法存款', 'warning');
        return;
    }
    
    player.gold -= 50;
    player.frozenGold = 50;
    player.frozenReturnFloor = gameState.floor + 3;
    
    addLog('存入银行 50 金币，3层后返还', 'system');
    updateUI();
    closeSpecialRoom();
}

// ==================== 楼层切换 ====================

function nextFloor() {
    gameState.floor++;
    
    // 银行返还
    if (gameState.player.frozenReturnFloor === gameState.floor && gameState.player.frozenGold > 0) {
        const returnAmount = Math.floor(gameState.player.frozenGold * 1.2);
        gameState.player.gold += returnAmount;
        addLog(`银行返还！获得 ${returnAmount} 金币（含利息）`, 'gold');
        gameState.player.frozenGold = 0;
    }
    
    // 血池效果结束
    if (gameState.player.bloodPoolActive) {
        gameState.player.attack /= 2;
        gameState.player.bloodPoolActive = false;
        addLog('离开了血池，攻击力恢复正常', 'system');
    }
    
    addLog(`进入第 ${gameState.floor} 层...`, 'system');
    
    if (gameState.floor > CONFIG.BOSS_FLOOR) {
        // 通关
        document.getElementById('gameOver').classList.add('active');
        document.querySelector('#gameOver h2').textContent = '🎉 债务自由！';
        document.getElementById('deathReason').textContent = 
            `你击败了金库守卫，逃离了债务地牢！剩余金币: ${Math.floor(gameState.player.gold)}`;
        gameState.gameOver = true;
        return;
    }
    
    generateMap(gameState.floor);
}

// ==================== 视觉效果 ====================

function showFloatingNumber(num, x, y, color) {
    const mapEl = document.getElementById('map');
    const cell = mapEl.children[y * CONFIG.MAP_WIDTH + x];
    if (!cell) return;
    
    const numEl = document.createElement('div');
    numEl.className = 'damage-number';
    numEl.textContent = num;
    numEl.style.color = color;
    numEl.style.left = '50%';
    numEl.style.top = '50%';
    cell.appendChild(numEl);
    
    setTimeout(() => numEl.remove(), 1000);
}

function updateCrackOverlay() {
    const overlay = document.getElementById('crackOverlay');
    const healthPercent = gameState.player.gold / gameState.player.maxGold;
    
    if (healthPercent < 0.5) {
        overlay.classList.add('active');
        overlay.innerHTML = '';
        
        const crackCount = Math.floor((0.5 - healthPercent) * 20);
        for (let i = 0; i < crackCount; i++) {
            const crack = document.createElement('div');
            crack.className = 'crack';
            crack.style.left = Math.random() * 100 + '%';
            crack.style.top = Math.random() * 100 + '%';
            crack.style.width = Math.random() * 200 + 50 + 'px';
            crack.style.height = Math.random() * 3 + 1 + 'px';
            crack.style.transform = `rotate(${Math.random() * 360}deg)`;
            overlay.appendChild(crack);
        }
    } else {
        overlay.classList.remove('active');
    }
}

// ==================== 游戏控制 ====================

document.addEventListener('keydown', (e) => {
    if (gameState.gameOver) return;
    if (document.querySelector('.modal.active')) return;
    
    switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
            movePlayer(0, -1);
            break;
        case 'ArrowDown':
        case 's':
        case 'S':
            movePlayer(0, 1);
            break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
            movePlayer(-1, 0);
            break;
        case 'ArrowRight':
        case 'd':
        case 'D':
            movePlayer(1, 0);
            break;
        case ' ':
            // 待机
            endTurn();
            break;
    }
});

function restartGame() {
    gameState = {
        floor: 1,
        turn: 0,
        nextInterestTurn: CONFIG.INTEREST_TURNS,
        player: {
            x: 1,
            y: 1,
            gold: CONFIG.INITIAL_GOLD,
            maxGold: CONFIG.INITIAL_GOLD,
            attack: CONFIG.INITIAL_ATTACK,
            defense: 0,
            interestInterval: CONFIG.INTEREST_TURNS,
            cursed: false,
            curseDuration: 0
        },
        map: [],
        enemies: [],
        items: [],
        shopItems: [],
        specialRoom: null,
        gameOver: false
    };
    
    document.getElementById('gameOver').classList.remove('active');
    document.getElementById('crackOverlay').classList.remove('active');
    document.getElementById('log').innerHTML = '<div class="log-entry system">游戏开始...</div>';
    
    generateMap(1);
}

// ==================== 图例说明功能 ====================

function showLegend() {
    const modal = document.getElementById('legendModal');
    modal.classList.add('active');
}

function closeLegend(event) {
    // 如果传入了event，检查点击的是否是遮罩层
    if (event && event.target !== document.getElementById('legendModal')) {
        return;
    }
    const modal = document.getElementById('legendModal');
    modal.classList.remove('active');
}

// ==================== 全屏功能 ====================

function toggleFullscreen() {
    const btn = document.getElementById('fullscreenBtn');
    
    if (!document.fullscreenElement &&
        !document.mozFullScreenElement &&
        !document.webkitFullscreenElement &&
        !document.msFullscreenElement) {
        // 进入全屏
        const docElm = document.documentElement;
        if (docElm.requestFullscreen) {
            docElm.requestFullscreen();
        } else if (docElm.mozRequestFullScreen) {
            docElm.mozRequestFullScreen();
        } else if (docElm.webkitRequestFullScreen) {
            docElm.webkitRequestFullScreen();
        } else if (docElm.msRequestFullscreen) {
            docElm.msRequestFullscreen();
        }
        btn.innerHTML = '⛶';
        btn.title = '退出全屏';
        addLog('进入全屏模式', 'system');
    } else {
        // 退出全屏
        if (document.exitFullscreen) {
            document.exitFullscreen();
        } else if (document.mozCancelFullScreen) {
            document.mozCancelFullScreen();
        } else if (document.webkitCancelFullScreen) {
            document.webkitCancelFullScreen();
        } else if (document.msExitFullscreen) {
            document.msExitFullscreen();
        }
        btn.innerHTML = '⛶';
        btn.title = '全屏模式';
        addLog('退出全屏模式', 'system');
    }
}

// 监听全屏变化事件（用户按ESC退出时同步按钮状态）
document.addEventListener('fullscreenchange', updateFullscreenBtn);
document.addEventListener('mozfullscreenchange', updateFullscreenBtn);
document.addEventListener('webkitfullscreenchange', updateFullscreenBtn);
document.addEventListener('msfullscreenchange', updateFullscreenBtn);

function updateFullscreenBtn() {
    const btn = document.getElementById('fullscreenBtn');
    if (document.fullscreenElement ||
        document.mozFullScreenElement ||
        document.webkitFullscreenElement ||
        document.msFullscreenElement) {
        btn.innerHTML = '⛶';
        btn.title = '退出全屏';
    } else {
        btn.innerHTML = '⛶';
        btn.title = '全屏模式';
    }
}

// ==================== 初始化 ====================

window.onload = () => {
    generateMap(1);
    addLog('你醒来时发现身处一个诡异的地牢...', 'system');
    addLog('金币就是你的生命，小心花费！', 'warning');
};
