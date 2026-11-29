/**
 * ESTUDEJÁ — MÓDULO 3D ISOMÉTRICO (arena3d.js)
 * Arquivo separado integrado ao app.js via window.Arena3D
 */

window.Arena3D = (function () {
  let cameraMode = 'iso'; // 'iso' ou 'top'

  function getSnakeOrderIndices(total, cols) {
    // Organiza as 60 casas em trilha contínua (zigue-zague)
    const order = [];
    const rows = Math.ceil(total / cols);
    for (let r = 0; r < rows; r++) {
      const rowItems = [];
      for (let c = 0; c < cols; c++) {
        const num = r * cols + c + 1;
        if (num <= total) rowItems.push(num);
      }
      if (r % 2 === 1) rowItems.reverse();
      order.push(...rowItems);
    }
    return order;
  }

  function renderBoard(state, buildAvatarFn) {
    const grid = document.getElementById('arena-60-grid');
    if (!grid || !state) return;

    const stage = document.getElementById('arena3d-stage');
    if (stage) {
      stage.classList.toggle('cam-top', cameraMode === 'top');
    }

    const iconMap = {
      facil: '🟢',
      desafio: '🔵',
      duelo: '⚔️',
      prenda: '🎭',
      proposta: '🎁',
      final: '🏰'
    };

    const cols = window.innerWidth <= 820 ? 6 : 10;
    const snakeTiles = getSnakeOrderIndices(60, cols);

    let html = '';
    snakeTiles.forEach(num => {
      const t = state.boardTypes[num - 1] || 'facil';
      const here = state.players.filter(p => p.pos === num);
      const pawnsHtml = here.map(p => {
        const animCls = state.jumpingPlayerId === p.id ? 'pawn3d-jumping' : 'pawn3d-idle';
        return `<span class="pawn3d-wrap ${animCls}" title="${p.nome}">${buildAvatarFn(p.avatar, 32)}</span>`;
      }).join('');

      html += `
        <div class="tile3d t-${t}" data-tile="${num}">
          <span class="tile3d-num">${num} ${iconMap[t]}</span>
          <div class="tile3d-pawns">${pawnsHtml}</div>
        </div>
      `;
    });

    grid.innerHTML = html;
  }

  async function animateDice(finalValue) {
    const cube = document.getElementById('dice3d-cube');
    const label = document.getElementById('dice3d-label');
    if (!cube) return;

    cube.classList.add('rolling');
    if (label) label.textContent = 'Rolando...';

    for (let i = 0; i < 6; i++) {
      cube.textContent = String(Math.floor(Math.random() * 6) + 1);
      await new Promise(r => setTimeout(r, 75));
    }

    cube.classList.remove('rolling');
    cube.textContent = String(finalValue);
    if (label) label.textContent = `Tirou ${finalValue}!`;
  }

  function toggleCamera() {
    cameraMode = cameraMode === 'iso' ? 'top' : 'iso';
    const stage = document.getElementById('arena3d-stage');
    const btn = document.getElementById('btn-cam-3d');
    if (stage) stage.classList.toggle('cam-top', cameraMode === 'top');
    if (btn) btn.textContent = cameraMode === 'iso' ? '📐 Vista Superior (2D)' : '🧊 Vista 3D Isométrica';
  }

  return {
    renderBoard,
    animateDice,
    toggleCamera
  };
})();
