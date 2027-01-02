/**
 * Root router sync helper for the structural validators.
 *
 * A repository that runs its own project-scoped init keeps the canonical
 * inline AGENTS.md template and appends the managed trust-layer block. Both
 * shapes are valid; any other drift is rejected.
 */
const ROUTER_START = '<!-- trust-layer:start -->';
const ROUTER_END = '<!-- trust-layer:end -->';
const MANAGED_NOTE = '<!-- Managed by trust-layer CLI. Remove with: node scripts/trust-layer.mjs uninstall -->';

export function managedRouterBlock(agentsTemplate, workflowTemplate) {
  return [
    ROUTER_START,
    MANAGED_NOTE,
    workflowTemplate.trim(),
    '',
    agentsTemplate.trim(),
    ROUTER_END,
  ].join('\n');
}

export function matchesInlineAgentsRouter(rootText, agentsTemplate, workflowTemplate) {
  if (rootText === agentsTemplate) return true;
  return rootText === `${agentsTemplate}\n${managedRouterBlock(agentsTemplate, workflowTemplate)}\n`;
}

export function canonicalAgentsRouterText(rootText, workflowTemplate) {
  const marker = `${ROUTER_START}\n`;
  const idx = rootText.indexOf(marker);
  if (idx < 0 || idx !== rootText.lastIndexOf(marker)) return rootText;
  if (!rootText.slice(0, idx).endsWith('\n\n')) return rootText;
  const base = rootText.slice(0, idx - 1);
  const suffix = rootText.slice(idx);
  if (suffix !== `${managedRouterBlock(base, workflowTemplate)}\n`) return rootText;
  return base;
}
