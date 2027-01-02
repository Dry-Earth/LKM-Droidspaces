// SPDX-License-Identifier: GPL-2.0-only
/*
 * Copyright (C) 2026 dere3046
 */

import { useState } from 'react';
import { isModuleLoaded } from '../api/config';
import { hasKo, parseSavedConfig, selectKmi } from '../api/parser';
import { getLangStrings, isLayoutOkState, SUBMODULE_SPECS } from '../i18n';
import type { Lang, StatusSnapshot } from '../types';

interface ModuleInternalsProps {
  lang: Lang;
  snapshot: StatusSnapshot;
}

interface TreeNode {
  key: string;
  label: string;
  detail?: string;
  chip?: { text: string; cls: string };
  muted?: boolean;
  children?: TreeNode[];
}

function ownerBadge(owner: string, lang: Lang): { text: string; cls: string } {
  const b = getLangStrings(lang).badges;
  if (owner === 'module') return { text: b.module, cls: 'chip-ok' };
  if (owner === 'kernel') return { text: b.kernel, cls: 'chip-info' };
  return { text: b.absent, cls: 'chip-muted' };
}

function stateBadgeClass(kind: string): string {
  if (kind === 'installed' || isLayoutOkState(kind)) return 'chip-ok';
  if (kind === 'refused' || kind === 'unverified') return 'chip-err';
  return 'chip-muted';
}

export function ModuleInternals({ lang, snapshot }: ModuleInternalsProps) {
  const dict = getLangStrings(lang);
  const zh = lang === 'zh';
  const f = snapshot.features;
  const unknown = zh ? '未上报' : 'Unknown';
  const noRuntime = snapshot.loaded ? unknown : dict.notLoaded;

  const parsedSaved = parseSavedConfig(snapshot.savedConfigText);
  const activeKmi = selectKmi(snapshot.kmis, parsedSaved.kmi, snapshot.meta.kmi);
  const displayKmi = snapshot.meta.kmi || parsedSaved.kmi || snapshot.kmis[0] || 'unknown';

  const rtBack = f?.runtime.pidnsBackends || snapshot.meta.pidBackends;
  const loadedBackend = snapshot.loaded
    ? rtBack === 'native'
      ? 'native'
      : rtBack === 'both'
        ? `both/${f?.runtime.pidnsImpl || 'main'}`
        : undefined
    : undefined;

  const idleStageVals = [
    dict.stageVals.wait,
    dict.stageVals.unprobed,
    dict.stageVals.uninstalled,
    dict.stageVals.nsOff,
    dict.stageVals.slotOff
  ];

  const nsUnknown = f?.runtime.pidns === 'unknown' || f?.runtime.ipcns === 'unknown';
  const stages = f
    ? [
        {
          name: dict.stages[0],
          val: f.runtime.moduleReady === 'yes' ? dict.stageVals.ready : dict.stageVals.bad,
          cls: f.runtime.moduleReady === 'yes' ? 'done' : 'fail'
        },
        {
          name: dict.stages[1],
          val: f.layoutTrusted ? dict.stageVals.trusted : dict.stageVals.untrusted,
          cls: f.layoutTrusted ? 'done' : 'fail'
        },
        {
          name: dict.stages[2],
          val: f.runtime.criticalHooks === 'ok' ? dict.stageVals.ok : dict.stageVals.degraded,
          cls: f.runtime.criticalHooks === 'ok' ? 'done' : 'warn'
        },
        {
          name: dict.stages[3],
          val: nsUnknown
            ? unknown
            : f.runtime.pidns === 'ready' && f.runtime.ipcns === 'ready'
              ? dict.stageVals.nsAll
              : f.runtime.pidns === 'ready' || f.runtime.ipcns === 'ready'
                ? dict.stageVals.nsPartial
                : dict.stageVals.nsOff,
          cls: f.runtime.pidns === 'ready' && f.runtime.ipcns === 'ready' ? 'done' : 'warn'
        },
        {
          name: dict.stages[4],
          val: f.runtime.syscallSlots === 'ready' ? dict.stageVals.slotOk : dict.stageVals.slotOff,
          cls: f.runtime.syscallSlots === 'ready' ? 'done' : 'fail'
        }
      ]
    : dict.stages.map((name, i) => ({ name, val: idleStageVals[i], cls: '' }));

  const doneCount = stages.filter((st) => st.cls === 'done').length;
  const summaryText =
    !snapshot.loaded || !f
      ? noRuntime
      : zh
        ? `${doneCount}/5 就绪`
        : `${doneCount}/5 ready`;
  const summaryCls =
    !snapshot.loaded || !f
      ? 'chip-muted'
      : doneCount === 5
        ? 'chip-ok'
        : doneCount >= 3
          ? 'chip-warn'
          : 'chip-err';

  const inactiveNs = (state: string) => ({
    text: state === 'unknown' ? unknown : dict.badges.off,
    cls: 'chip-muted'
  });

  const coreRows = f
    ? [
        {
          title: dict.subsystems.pidns,
          sub:
            f.runtime.pidns === 'ready'
              ? f.runtime.pidnsImpl
              : f.runtime.pidns === 'unknown'
                ? unknown
                : dict.badges.off,
          badge:
            f.runtime.pidns === 'ready'
              ? { text: dict.badges.active, cls: 'chip-ok' }
              : inactiveNs(f.runtime.pidns)
        },
        {
          title: dict.subsystems.ipcns,
          sub:
            f.runtime.ipcns === 'ready'
              ? f.capabilities.ipc_ns.owner === 'kernel'
                ? zh
                  ? '内核原生'
                  : 'kernel'
                : zh
                  ? '模块接管'
                  : 'module'
              : f.runtime.ipcns === 'unknown'
                ? unknown
                : dict.badges.off,
          badge:
            f.runtime.ipcns === 'ready'
              ? ownerBadge(f.capabilities.ipc_ns.owner, lang)
              : inactiveNs(f.runtime.ipcns)
        },
        {
          title: dict.subsystems.sysvipc,
          sub:
            f.capabilities.sysvipc.owner === 'module'
              ? zh
                ? '模块接管'
                : 'module'
              : f.capabilities.sysvipc.owner === 'kernel'
                ? zh
                  ? '内核原生'
                  : 'kernel'
                : zh
                  ? '未校验'
                  : 'unverified',
          badge: ownerBadge(f.capabilities.sysvipc.owner, lang)
        },
        {
          title: dict.subsystems.mqueue,
          sub:
            f.runtime.mqueueFs === 'up'
              ? zh
                ? 'mqueuefs 就绪'
                : 'mqueuefs ready'
              : f.capabilities.posix_mqueue.owner === 'kernel'
                ? zh
                  ? '内核原生'
                  : 'kernel'
                : dict.badges.off,
          badge:
            f.runtime.mqueueFs === 'up'
              ? { text: dict.badges.module, cls: 'chip-ok' }
              : ownerBadge(f.capabilities.posix_mqueue.owner, lang)
        },
        {
          title: dict.subsystems.procNspid,
          sub: `${f.runtime.procNs === 'ready' ? 'ns ok' : 'ns off'} · ${
            f.runtime.nspidStatus === 'ready' ? f.runtime.nspidInsert : 'status off'
          }`,
          badge:
            f.runtime.procNs === 'ready' && f.runtime.nspidStatus === 'ready'
              ? { text: dict.badges.active, cls: 'chip-ok' }
              : { text: dict.badges.partial, cls: 'chip-muted' }
        }
      ]
    : [];

  const vendor = snapshot.activeVendorParams;
  const visibleSubs = SUBMODULE_SPECS.filter(
    (sub) => hasKo(snapshot.kos, activeKmi, sub.id) || isModuleLoaded(snapshot, sub.id)
  );
  const loadedSubs = visibleSubs.filter((sub) => isModuleLoaded(snapshot, sub.id)).length;
  const okHooksCount = f ? f.hooks.filter((h) => h.state === 'installed').length : 0;

  const stageNodes: TreeNode[] = stages.map((st, i) => ({
    key: `stage-${i}`,
    label: st.name,
    chip: {
      text: st.val,
      cls:
        st.cls === 'done'
          ? 'chip-ok'
          : st.cls === 'warn'
            ? 'chip-warn'
            : st.cls === 'fail'
              ? 'chip-err'
              : 'chip-muted'
    }
  }));

  const coreNodes: TreeNode[] = f
    ? coreRows.map((row, i) => ({
        key: `core-${i}`,
        label: row.title,
        detail: row.sub,
        chip: row.badge
      }))
    : [
        {
          key: 'core-none',
          label: snapshot.loaded ? dict.hero.noRuntime[1] : dict.unloadedHint,
          muted: true
        }
      ];

  const metricNodes: TreeNode[] = f
    ? [
        { key: 'm-route', label: dict.metrics.route, detail: f.runtime.hookRoutePolicy },
        {
          key: 'm-gate',
          label: dict.metrics.gate,
          detail: f.runtime.gate === 'global' ? dict.metrics.global : dict.metrics.gated
        },
        {
          key: 'm-degrade',
          label: dict.metrics.degrade,
          detail: f.runtime.degrade === 'yes' ? dict.metrics.yes : dict.metrics.no
        },
        { key: 'm-compat32', label: dict.metrics.compat32, detail: f.capabilities.compat32.owner },
        {
          key: 'm-slots',
          label: dict.metrics.slots,
          detail: `clone=${f.runtime.slotsClone} 64=${f.runtime.slotsIpc64} 32=${f.runtime.slotsIpc32}`
        }
      ]
    : [];

  const subNodes: TreeNode[] = visibleSubs.length
    ? visibleSubs.map((sub) => {
        const loaded = isModuleLoaded(snapshot, sub.id);
        const detail =
          sub.id === 'droid_lkm_vendor'
            ? loaded
              ? `ghost=${vendor.ghost ?? '?'} · ${vendor.ghost_match ?? '?'}`
              : dict.notLoaded
            : loaded
              ? zh
                ? '已注册'
                : 'registered'
              : dict.notLoaded;
        const idPart = sub.label[lang] === sub.id ? '' : sub.id;
        return {
          key: sub.id,
          label: sub.label[lang],
          detail: [idPart, detail].filter(Boolean).join(' · '),
          chip: {
            text: loaded ? dict.badges.loaded : dict.badges.unloaded,
            cls: loaded ? 'chip-ok' : 'chip-muted'
          }
        };
      })
    : [{ key: 'subs-none', label: dict.noSubForKmi, muted: true }];

  const hookNodes: TreeNode[] =
    !snapshot.loaded || !f || !f.hooks.length
      ? [{ key: 'hooks-none', label: dict.notLoaded, muted: true }]
      : f.hooks.map((h, i) => ({
          key: `hook-${i}-${h.name}`,
          label: h.name,
          detail: h.route,
          chip: { text: dict.badges[h.state] || h.state, cls: stateBadgeClass(h.state) }
        }));

  const layoutNodes: TreeNode[] =
    !snapshot.loaded || !f || !f.layout.length
      ? [{ key: 'layout-none', label: dict.notLoaded, muted: true }]
      : f.layout.map((item, i) => ({
          key: `layout-${i}-${item.field}`,
          label: item.field,
          detail: `live=${item.live}`,
          chip: {
            text: isLayoutOkState(item.state) ? dict.badges.verified : dict.badges.unverified,
            cls: stateBadgeClass(item.state)
          }
        }));

  const groups: TreeNode[] = [
    { key: 'stages', label: dict.readinessTitle, children: stageNodes },
    { key: 'core', label: dict.coreGroupTitle, detail: 'droid_lkm', children: coreNodes },
    ...(f ? [{ key: 'metrics', label: dict.metricsTitle, children: metricNodes }] : []),
    {
      key: 'subs',
      label: dict.subGroupTitle,
      detail: dict.subGroupHint,
      chip: {
        text: `${loadedSubs}/${visibleSubs.length}`,
        cls: visibleSubs.length && loadedSubs === visibleSubs.length ? 'chip-ok' : 'chip-muted'
      },
      children: subNodes
    },
    {
      key: 'hooks',
      label: dict.hooksTitle,
      chip: {
        text: f ? `${okHooksCount}/${f.hooks.length}` : '0/0',
        cls: f && f.hooks.length && okHooksCount === f.hooks.length ? 'chip-ok' : 'chip-muted'
      },
      children: hookNodes
    },
    {
      key: 'layout',
      label: dict.layoutTitle,
      chip: {
        text:
          !snapshot.loaded || !f
            ? dict.notLoaded
            : f.layoutTrusted
              ? dict.badges.trustedYes
              : dict.badges.trustedNo,
        cls: !snapshot.loaded || !f ? 'chip-muted' : f.layoutTrusted ? 'chip-ok' : 'chip-err'
      },
      children: layoutNodes
    }
  ];

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({
    hooks: true,
    layout: true
  });

  const toggle = (key: string) =>
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));

  const allCollapsed = groups.every((g) => collapsed[g.key]);
  const toggleAll = () => {
    const next = !allCollapsed;
    const state: Record<string, boolean> = {};
    for (const g of groups) {
      state[g.key] = next;
    }
    setCollapsed(state);
  };

  const renderNodes = (nodes: TreeNode[], ancestorPrefix: string) =>
    nodes.map((node, idx) => {
      const isLast = idx === nodes.length - 1;
      const branch = `${ancestorPrefix}${isLast ? '└── ' : '├── '}`;
      const childPrefix = `${ancestorPrefix}${isLast ? '    ' : '│   '}`;
      const hasKids = Boolean(node.children && node.children.length);
      const open = hasKids && !collapsed[node.key];
      const content = (
        <>
          <span className="pt-pre" aria-hidden="true">
            {branch}
          </span>
          <span className="pt-chev" aria-hidden="true">
            {hasKids ? (open ? '▾' : '▸') : ''}
          </span>
          <span className={`pt-label${node.muted ? ' pt-muted' : ''}`}>{node.label}</span>
          {node.detail && (
            <span className="pt-detail" title={node.detail}>
              {node.detail}
            </span>
          )}
          {node.chip && <span className={`chip pt-chip ${node.chip.cls}`}>{node.chip.text}</span>}
        </>
      );
      return (
        <div className="pt-item" key={node.key}>
          {hasKids ? (
            <button
              type="button"
              className="pt-row pt-branch"
              aria-expanded={open}
              onClick={() => toggle(node.key)}
            >
              {content}
            </button>
          ) : (
            <div className="pt-row pt-leaf">{content}</div>
          )}
          {hasKids && open && renderNodes(node.children ?? [], childPrefix)}
        </div>
      );
    });

  return (
    <>
      <div className="card">
        <div className="card-title">
          <span>{dict.readinessTitle}</span>
          <span className="pt-head-right">
            <button type="button" className="pt-act" onClick={toggleAll}>
              {allCollapsed ? dict.expandAll : dict.collapseAll}
            </button>
            <span className={`chip ${summaryCls}`}>{summaryText}</span>
          </span>
        </div>

        <div className="pt-tree">
          <div className="pt-root">
            <span className="pt-chev" aria-hidden="true">
              ▾
            </span>
            <span className="pt-label">droid_lkm</span>
            <span className="pt-detail" title={`@ ${displayKmi}`}>
              @ {displayKmi}
              {loadedBackend ? ` · ${loadedBackend}` : ''}
            </span>
            <span className={`chip pt-chip ${snapshot.loaded ? 'chip-ok' : 'chip-muted'}`}>
              {snapshot.loaded ? dict.badges.loaded : dict.notLoaded}
            </span>
          </div>
          {renderNodes(groups, '')}
        </div>
      </div>
    </>
  );
}
