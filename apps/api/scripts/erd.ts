/**
 * Writes docs/ER_DIAGRAM.md — a Mermaid ER diagram generated from the Prisma schema's DMMF,
 * so the diagram can never drift from the real data model. Run: `pnpm --filter api erd`.
 */
import { Prisma } from '@prisma/client';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

type Field = (typeof Prisma.dmmf.datamodel.models)[number]['fields'][number];

const models = Prisma.dmmf.datamodel.models;
// Cardinality markers, read from each end of the relation.
const leftEnd = (f: Field) => (f.isList ? '}o' : f.isRequired ? '||' : '|o');
const rightEnd = (f: Field) => (f.isList ? 'o{' : f.isRequired ? '||' : 'o|');

const out = ['erDiagram'];
for (const m of models) {
  out.push(`  ${m.name} {`);
  const fks = new Set(m.fields.flatMap((f) => f.relationFromFields ?? []));
  for (const f of m.fields.filter((x) => x.kind !== 'object')) {
    const keys = [f.isId && 'PK', fks.has(f.name) && 'FK', f.isUnique && !f.isId && 'UK'].filter(Boolean).join(', ');
    out.push(`    ${f.type}${f.isList ? '_list' : ''} ${f.name}${keys ? ` ${keys}` : ''}${f.isRequired ? '' : ' "optional"'}`);
  }
  out.push('  }');
}
const drawn = new Set<string>();
for (const m of models) {
  for (const f of m.fields.filter((x) => x.kind === 'object' && x.relationName)) {
    if (drawn.has(f.relationName!)) continue;
    drawn.add(f.relationName!);
    const back = models.find((x) => x.name === f.type)!.fields.find((x) => x.relationName === f.relationName && x !== f)!;
    out.push(`  ${m.name} ${leftEnd(back)}--${rightEnd(f)} ${f.type} : ${f.name}`);
  }
}

const doc = `# MedCore HMS — Entity-relationship diagram

Generated from \`apps/api/prisma/schema.prisma\` by \`pnpm --filter api erd\` — do not edit by hand.
${models.length} models · ${drawn.size} relationships. Every tenant-owned table carries \`hospitalId\`.

\`\`\`mermaid
${out.join('\n')}
\`\`\`
`;
const target = join(__dirname, '..', '..', '..', 'docs', 'ER_DIAGRAM.md');
writeFileSync(target, doc);
console.log(`ER diagram: ${models.length} models, ${drawn.size} relationships → ${target}`);
