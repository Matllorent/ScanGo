const fs = require('fs');
let c = fs.readFileSync('public/js/menu/iceCreamHeuristics.js', 'utf8');
const cNorm = c.replace(/\r\n/g, '\n');
const lines = cNorm.split('\n');

for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes("if (n.includes('especial') || n.includes('premium') || n.includes('autor') || n.includes('postre')")) {
    // Este es el bloque Postres que está antes que Especiales. Lo movemos después.
    // Reemplazamos esta línea con solo el bloque Especiales
    lines[i] = `  if (n.includes('especial') || n.includes('premium') || n.includes('autor')) return 'Especiales';`;
    
    // Buscar la siguiente línea que sea el bloque Especiales (el que está después)
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].includes("if (n.includes('especial') || n.includes('premium') || n.includes('autor')) return 'Especiales';")) {
        // Reemplazar ese bloque con el bloque Postres
        lines[j] = `  if (n.includes('postre') || n.includes('pastel') || n.includes('torta') || n.includes('flan') || n.includes('cheesecake') || n.includes('tiramis\u00fa') || n.includes('tiramisu') || n.includes('pavlova') || n.includes('merengada') || n.includes('merengue') || n.includes('sundae') || n.includes('split') || n.includes('banana split') || n.includes('copeta') || n.includes('copa') || n.includes('alfajor') || n.includes('bud\u00edn') || n.includes('budin')) return 'Postres';`;
        break;
      }
    }
    break;
  }
}

const c2 = lines.join('\n');
fs.writeFileSync('public/js/menu/iceCreamHeuristics.js', c2.replace(/\n/g, '\r\n'), 'utf8');
console.log('Categorías reordenadas OK');
