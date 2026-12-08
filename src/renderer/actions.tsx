// AI-generated
// Actions utilisateur : dialogues + appels git.
import { api } from './api';
import { useDialogs } from './components/Dialogs';
import { useRepo } from './repoContext';
import { short } from './util';
import type { Commit, RefInfo, RemoteInfo, StashInfo } from '../shared/types';

export function useActions() {
  const ctx = useRepo();
  const dlg = useDialogs();
  const { repo, snap, run } = ctx;
  const st = snap.status;
  const locals = snap.refs.filter((r) => r.type === 'head');
  const remoteRefs = snap.refs.filter((r) => r.type === 'remote');
  const remoteNames = snap.remotes.map((r) => r.name);
  const defaultRemote = () => (st.upstream ? st.upstream.split('/')[0] : remoteNames.includes('origin') ? 'origin' : remoteNames[0]);
  const needRemote = async () => {
    if (remoteNames.length) return true;
    await dlg.alert('Aucune remote', 'Ce dépôt n\'a aucune remote. Ajoutez-en une depuis la section REMOTES de la barre latérale.');
    return false;
  };

  type GitOutput = { out: string; err: string };
  /** Affiche la sortie (stdout + stderr) d'une commande git dans une grande boîte de dialogue. */
  const showGitOutput = async (cmd: string, res: GitOutput | null) => {
    if (!res) return;
    const text = [res.out.trim(), res.err.trim()].filter(Boolean).join('\n').trim();
    if (!text) return;
    const lines = text.split('\n');
    const body = lines.length > 300 ? lines.slice(0, 300).join('\n') + `\n… (${lines.length - 300} lignes de plus dans le journal d'activité)` : text;
    await dlg.output(`Sortie de « ${cmd} »`, body, { width: 820, height: 540 });
  };

  const a = {
    async fetch() {
      if (!(await needRemote())) return;
      const r = await dlg.form({
        title: 'Récupérer (fetch)',
        okLabel: 'Récupérer',
        fields: [
          { name: 'remote', label: 'Remote', type: 'select', value: '', options: [{ value: '', label: 'Toutes les remotes' }, ...remoteNames.map((n) => ({ value: n, label: n }))] },
          { name: 'prune', label: 'Élaguer les branches distantes supprimées (--prune)', type: 'checkbox', value: true },
          { name: 'tags', label: 'Récupérer tous les tags', type: 'checkbox', value: false },
        ],
      });
      if (!r) return;
      let res: GitOutput | null = null;
      await run('Récupération…', async () => {
        res = await api.fetch(repo, { remote: r.remote || undefined, prune: r.prune, tags: r.tags });
      });
      await showGitOutput('git fetch', res);
    },

    async pull() {
      if (!(await needRemote())) return;
      const up = st.upstream?.split('/');
      const r = await dlg.form({
        title: 'Tirer (pull)',
        okLabel: 'Tirer',
        fields: [
          { name: 'remote', label: 'Depuis la remote', type: 'select', value: up?.[0] ?? defaultRemote(), options: remoteNames.map((n) => ({ value: n, label: n })) },
          {
            name: 'branch', label: 'Branche distante', type: 'text', required: true,
            value: up ? up.slice(1).join('/') : st.branch ?? '',
          },
          { name: 'info', type: 'info', label: `Dans la branche locale : ${st.branch ?? '(HEAD détachée)'}` },
          { name: 'rebase', label: 'Rebaser au lieu de fusionner (--rebase)', type: 'checkbox', value: ctx.prefs.pullRebase },
        ],
      });
      if (!r) return;
      let res: GitOutput | null = null;
      await run('Tirage…', async () => {
        res = await api.pull(repo, { remote: r.remote, branch: r.branch, rebase: r.rebase });
      });
      await showGitOutput('git pull', res);
    },

    async push(branch?: string) {
      if (!(await needRemote())) return;
      const def = branch ?? st.branch;
      const r = await dlg.form({
        title: 'Pousser (push)',
        okLabel: 'Pousser',
        fields: [
          { name: 'remote', label: 'Vers la remote', type: 'select', value: defaultRemote(), options: remoteNames.map((n) => ({ value: n, label: n })) },
          {
            name: 'branches', label: 'Branches à pousser', type: 'checklist', value: def ? [def] : [],
            options: locals.map((b) => ({ value: b.name, label: b.name + (b.upstream ? `  →  ${b.upstream}` : '  (nouvelle, suivi activé)') })),
          },
          { name: 'tags', label: 'Pousser tous les tags', type: 'checkbox', value: false },
          { name: 'force', label: 'Forcer (--force-with-lease)', type: 'checkbox', value: false },
        ],
      });
      if (!r) return;
      if (!r.branches.length && !r.tags) return;
      if (r.force && !(await dlg.confirm({ title: 'Push forcé', message: 'Le push forcé peut écraser des commits distants. Continuer ?', danger: true, okLabel: 'Forcer' }))) return;
      const setUpstream = (r.branches as string[]).some((b) => !locals.find((l) => l.name === b)?.upstream);
      let res: GitOutput | null = null;
      await run('Envoi…', async () => {
        res = await api.push(repo, { remote: r.remote, branches: r.branches, tags: r.tags, force: r.force, setUpstream });
      });
      await showGitOutput('git push', res);
    },

    async createBranch(start?: string) {
      const r = await dlg.form({
        title: 'Nouvelle branche',
        okLabel: 'Créer la branche',
        fields: [
          { name: 'name', label: 'Nom de la branche', type: 'text', required: true },
          { name: 'info', type: 'info', label: `À partir de : ${start ? short(start) : st.branch ?? 'HEAD'}` },
          { name: 'checkout', label: 'Basculer sur la nouvelle branche', type: 'checkbox', value: true },
        ],
      });
      if (r) await run('Création de la branche…', () => api.createBranch(repo, r.name.trim(), start ?? null, r.checkout));
    },

    checkout: (name: string) => run(`Bascule sur ${name}…`, () => api.checkout(repo, name)),

    async checkoutRemote(ref: RefInfo) {
      const localName = ref.name.slice((ref.remote?.length ?? 0) + 1);
      const existing = locals.find((l) => l.name === localName);
      if (existing) {
        if (await dlg.confirm({ title: 'Branche existante', message: `La branche locale « ${localName} » existe déjà. Basculer dessus ?` }))
          await a.checkout(localName);
        return;
      }
      const r = await dlg.form({
        title: 'Récupérer une branche distante',
        okLabel: 'Basculer',
        fields: [
          { name: 'info', type: 'info', label: `Branche distante : ${ref.name}` },
          { name: 'name', label: 'Nom de la branche locale', type: 'text', value: localName, required: true },
        ],
      });
      if (r) await run('Bascule…', () => api.checkoutRemote(repo, ref.name, r.name.trim()));
    },

    async checkoutCommit(sha: string) {
      if (
        await dlg.confirm({
          title: 'HEAD détachée',
          message: `Basculer sur le commit ${short(sha)} ? Vous serez en « HEAD détachée » : créez une branche pour conserver vos futurs commits.`,
        })
      )
        await run('Bascule…', () => api.checkout(repo, sha));
    },

    async deleteBranch(b: RefInfo) {
      if (b.current) return dlg.alert('Suppression impossible', 'Vous ne pouvez pas supprimer la branche courante.');
      const r = await dlg.form({
        title: 'Supprimer la branche',
        okLabel: 'Supprimer',
        danger: true,
        message: `Supprimer la branche locale « ${b.name} » ?`,
        fields: [
          { name: 'force', label: 'Forcer même si elle n\'est pas fusionnée (-D)', type: 'checkbox', value: false },
          ...(b.upstream ? [{ name: 'remote', label: `Supprimer aussi ${b.upstream}`, type: 'checkbox' as const, value: false }] : []),
        ],
      });
      if (!r) return;
      await run('Suppression…', async () => {
        await api.deleteBranch(repo, b.name, r.force);
        if (r.remote && b.upstream) {
          const [rem, ...rest] = b.upstream.split('/');
          await api.deleteRemoteBranch(repo, rem, rest.join('/'));
        }
      });
    },

    async deleteRemoteBranch(ref: RefInfo) {
      const branch = ref.name.slice((ref.remote?.length ?? 0) + 1);
      if (await dlg.confirm({ title: 'Supprimer la branche distante', message: `Supprimer « ${branch} » sur la remote ${ref.remote} ? Cette action affecte tous les utilisateurs du dépôt.`, danger: true, okLabel: 'Supprimer' }))
        await run('Suppression…', () => api.deleteRemoteBranch(repo, ref.remote!, branch));
    },

    async renameBranch(b: RefInfo) {
      const r = await dlg.form({ title: 'Renommer la branche', okLabel: 'Renommer', fields: [{ name: 'name', label: 'Nouveau nom', type: 'text', value: b.name, required: true }] });
      if (r && r.name.trim() !== b.name) await run('Renommage…', () => api.renameBranch(repo, b.name, r.name.trim()));
    },

    async setUpstream(b: RefInfo) {
      if (!remoteRefs.length) return dlg.alert('Aucune branche distante', 'Récupérez d\'abord les branches distantes (fetch).');
      const r = await dlg.form({
        title: `Suivi de ${b.name}`,
        fields: [{ name: 'up', label: 'Branche distante suivie', type: 'select', value: b.upstream ?? remoteRefs[0].name, options: remoteRefs.map((x) => ({ value: x.name, label: x.name })) }],
      });
      if (r) await run('Configuration du suivi…', () => api.setUpstream(repo, b.name, r.up));
    },

    async merge(ref?: string) {
      if (!st.branch) return dlg.alert('Fusion impossible', 'Basculez d\'abord sur une branche.');
      const candidates = [...locals.filter((l) => !l.current), ...remoteRefs].map((x) => ({ value: x.name, label: x.name }));
      const r = await dlg.form({
        title: `Fusionner dans ${st.branch}`,
        okLabel: 'Fusionner',
        fields: [
          ref
            ? { name: 'ref', type: 'info', label: `Fusionner ${ref.length === 40 ? short(ref) : ref} dans ${st.branch}` }
            : { name: 'ref', label: 'Branche à fusionner', type: 'select', value: candidates[0]?.value ?? '', options: candidates },
          { name: 'noFf', label: 'Toujours créer un commit de fusion (--no-ff)', type: 'checkbox', value: false },
          { name: 'squash', label: 'Écraser en un seul changement (--squash)', type: 'checkbox', value: false },
          { name: 'noCommit', label: 'Ne pas valider automatiquement (--no-commit)', type: 'checkbox', value: false },
        ],
      });
      if (!r) return;
      const target = ref ?? r.ref;
      if (!target) return;
      const ok = await run('Fusion…', () => api.merge(repo, target, { noFf: r.noFf, squash: r.squash, noCommit: r.noCommit }));
      if (!ok) ctx.setView({ kind: 'status' });
    },

    async rebase(onto: string) {
      if (!st.branch) return dlg.alert('Rebase impossible', 'Basculez d\'abord sur une branche.');
      if (
        await dlg.confirm({
          title: 'Rebaser',
          message: `Rebaser la branche ${st.branch} sur ${onto.length === 40 ? short(onto) : onto} ? Les commits de ${st.branch} seront réécrits.`,
          okLabel: 'Rebaser',
        })
      ) {
        const ok = await run('Rebase…', () => api.rebase(repo, onto));
        if (!ok) ctx.setView({ kind: 'status' });
      }
    },

    async createTag(target?: string) {
      const r = await dlg.form({
        title: 'Nouveau tag',
        okLabel: 'Créer le tag',
        fields: [
          { name: 'name', label: 'Nom du tag', type: 'text', required: true, placeholder: 'v1.0.0' },
          { name: 'info', type: 'info', label: `Sur le commit : ${target ? short(target) : 'HEAD'}` },
          { name: 'message', label: 'Message (tag annoté, facultatif)', type: 'textarea' },
          ...(remoteNames.length
            ? [
                { name: 'push', label: 'Pousser le tag', type: 'checkbox' as const, value: false },
                { name: 'remote', label: 'Remote', type: 'select' as const, value: defaultRemote(), options: remoteNames.map((n) => ({ value: n, label: n })), visible: (v: Record<string, any>) => v.push },
              ]
            : []),
        ],
      });
      if (!r) return;
      await run('Création du tag…', async () => {
        await api.createTag(repo, r.name.trim(), target ?? 'HEAD', r.message?.trim() || null);
        if (r.push) await api.pushTag(repo, r.remote, r.name.trim());
      });
    },

    async deleteTag(name: string) {
      const r = await dlg.form({
        title: 'Supprimer le tag',
        danger: true,
        okLabel: 'Supprimer',
        message: `Supprimer le tag « ${name} » ?`,
        fields: remoteNames.length
          ? [
              { name: 'remote', label: 'Supprimer aussi sur la remote', type: 'checkbox', value: false },
              { name: 'which', label: 'Remote', type: 'select', value: defaultRemote(), options: remoteNames.map((n) => ({ value: n, label: n })), visible: (v) => v.remote },
            ]
          : [],
      });
      if (!r) return;
      await run('Suppression du tag…', async () => {
        await api.deleteTag(repo, name);
        if (r.remote) await api.deleteRemoteTag(repo, r.which, name);
      });
    },

    async pushTag(name: string) {
      if (!(await needRemote())) return;
      const r = await dlg.form({ title: `Pousser le tag ${name}`, okLabel: 'Pousser', fields: [{ name: 'remote', label: 'Remote', type: 'select', value: defaultRemote(), options: remoteNames.map((n) => ({ value: n, label: n })) }] });
      if (r) await run('Envoi du tag…', () => api.pushTag(repo, r.remote, name));
    },

    async stash() {
      const r = await dlg.form({
        title: 'Remiser les modifications (stash)',
        okLabel: 'Remiser',
        fields: [
          { name: 'message', label: 'Message', type: 'text' },
          { name: 'keepIndex', label: 'Conserver les modifications indexées', type: 'checkbox', value: false },
          { name: 'untracked', label: 'Inclure les fichiers non suivis', type: 'checkbox', value: false },
        ],
      });
      if (r) await run('Remise…', () => api.stashSave(repo, r.message.trim(), { keepIndex: r.keepIndex, untracked: r.untracked }));
    },

    async applyStash(s: StashInfo, pop: boolean) {
      const ok = await run(pop ? 'Application et suppression de la remise…' : 'Application de la remise…', () => api.stashApply(repo, s.ref, pop));
      if (ok) ctx.setView({ kind: 'status' });
    },

    async dropStash(s: StashInfo) {
      if (await dlg.confirm({ title: 'Supprimer la remise', message: `Supprimer définitivement « ${s.message} » ?`, danger: true, okLabel: 'Supprimer' })) {
        await run('Suppression de la remise…', () => api.stashDrop(repo, s.ref));
        if (ctx.view.kind === 'stash') ctx.setView({ kind: 'history' });
      }
    },

    async discardAll() {
      const r = await dlg.form({
        title: 'Rejeter toutes les modifications',
        danger: true,
        okLabel: 'Tout rejeter',
        message: 'Toutes les modifications des fichiers suivis (indexées ou non) seront perdues. Cette action est irréversible.',
        fields: [{ name: 'untracked', label: 'Supprimer aussi les fichiers non suivis (git clean -fd)', type: 'checkbox', value: false }],
      });
      if (r) await run('Rejet des modifications…', () => api.discardAll(repo, r.untracked));
    },

    async resetTo(c: Commit) {
      const r = await dlg.form({
        title: `Réinitialiser ${st.branch ?? 'HEAD'} à ce commit`,
        okLabel: 'Réinitialiser',
        message: `${short(c.sha)} — ${c.subject}`,
        fields: [
          {
            name: 'mode', label: 'Mode', type: 'select', value: 'mixed',
            options: [
              { value: 'soft', label: 'Souple — garde toutes les modifications indexées' },
              { value: 'mixed', label: 'Mixte — garde les modifications, non indexées' },
              { value: 'hard', label: 'Dur — supprime toutes les modifications locales' },
            ],
          },
        ],
      });
      if (!r) return;
      if (r.mode === 'hard' && !(await dlg.confirm({ title: 'Réinitialisation dure', message: 'Toutes les modifications non validées seront perdues. Continuer ?', danger: true, okLabel: 'Réinitialiser' }))) return;
      await run('Réinitialisation…', () => api.reset(repo, c.sha, r.mode));
    },

    async revert(c: Commit) {
      if (await dlg.confirm({ title: 'Inverser le commit', message: `Créer un commit qui annule ${short(c.sha)} — ${c.subject} ?`, okLabel: 'Inverser' })) {
        const ok = await run('Inversion…', () => api.revert(repo, c.sha, c.parents.length > 1));
        if (!ok) ctx.setView({ kind: 'status' });
      }
    },

    async cherryPick(c: Commit) {
      const r = await dlg.form({
        title: 'Cherry-pick',
        okLabel: 'Appliquer',
        message: `Appliquer ${short(c.sha)} — ${c.subject} sur ${st.branch ?? 'HEAD'} ?`,
        fields: [{ name: 'noCommit', label: 'Ne pas valider automatiquement', type: 'checkbox', value: false }],
      });
      if (!r) return;
      const ok = await run('Cherry-pick…', () => api.cherryPick(repo, c.sha, c.parents.length > 1, r.noCommit));
      if (!ok || r.noCommit) ctx.setView({ kind: 'status' });
    },

    continueOp: () => run('Poursuite…', () => api.continueOp(repo)),
    async abortOp() {
      if (await dlg.confirm({ title: 'Annuler l\'opération', message: 'Abandonner l\'opération en cours et revenir à l\'état précédent ?', danger: true, okLabel: 'Abandonner' }))
        await run('Annulation…', () => api.abortOp(repo));
    },
    skipRebase: () => run('Passage du commit…', () => api.skipRebase(repo)),

    async addRemote() {
      const r = await dlg.form({
        title: 'Ajouter une remote',
        okLabel: 'Ajouter',
        fields: [
          { name: 'name', label: 'Nom', type: 'text', value: remoteNames.length ? '' : 'origin', required: true },
          { name: 'url', label: 'URL', type: 'text', required: true, placeholder: 'git@exemple.com:equipe/projet.git' },
          { name: 'fetch', label: 'Récupérer immédiatement', type: 'checkbox', value: true },
        ],
      });
      if (!r) return;
      await run('Ajout de la remote…', async () => {
        await api.addRemote(repo, r.name.trim(), r.url.trim());
        if (r.fetch) await api.fetch(repo, { remote: r.name.trim(), prune: true });
      });
    },
    async editRemote(rem: RemoteInfo) {
      const r = await dlg.form({ title: `Remote ${rem.name}`, okLabel: 'Enregistrer', fields: [{ name: 'url', label: 'URL', type: 'text', value: rem.fetchUrl, required: true }] });
      if (r) await run('Modification de la remote…', () => api.setRemoteUrl(repo, rem.name, r.url.trim()));
    },
    async removeRemote(rem: RemoteInfo) {
      if (await dlg.confirm({ title: 'Supprimer la remote', message: `Supprimer la remote « ${rem.name} » et ses branches de suivi ?`, danger: true, okLabel: 'Supprimer' }))
        await run('Suppression de la remote…', () => api.removeRemote(repo, rem.name));
    },

    async repoSettings() {
      const id = await api.getIdentity(repo);
      const r = await dlg.form({
        title: 'Paramètres du dépôt',
        okLabel: 'Enregistrer',
        message: `Identité globale : ${id.globalName || '—'} <${id.globalEmail || '—'}>`,
        fields: [
          { name: 'info', type: 'info', label: 'Laissez vide pour utiliser l\'identité globale.' },
          { name: 'name', label: 'Nom (pour ce dépôt)', type: 'text', value: id.localName },
          { name: 'email', label: 'E-mail (pour ce dépôt)', type: 'text', value: id.localEmail },
        ],
      });
      if (r) await run('Enregistrement…', () => api.setIdentity(repo, 'local', r.name.trim(), r.email.trim()));
    },

    async gitflow() {
      const cfg = await api.flowConfig(repo);
      if (!cfg) {
        const master = locals.find((l) => l.name === 'main') ? 'main' : 'master';
        const r = await dlg.form({
          title: 'Initialiser git-flow',
          okLabel: 'Initialiser',
          fields: [
            { name: 'master', label: 'Branche de production', type: 'text', value: master, required: true },
            { name: 'develop', label: 'Branche de développement', type: 'text', value: 'develop', required: true },
            { name: 'feature', label: 'Préfixe des fonctionnalités', type: 'text', value: 'feature/' },
            { name: 'release', label: 'Préfixe des versions', type: 'text', value: 'release/' },
            { name: 'hotfix', label: 'Préfixe des correctifs', type: 'text', value: 'hotfix/' },
            { name: 'versionTag', label: 'Préfixe des tags de version', type: 'text', value: '' },
          ],
        });
        if (r) await run('Initialisation de git-flow…', () => api.flowInit(repo, r as any));
        return;
      }
      const cur = st.branch ?? '';
      const current = (['feature', 'release', 'hotfix'] as const).find((t) => cur.startsWith(cfg[t]));
      const opts = [
        { value: 'start-feature', label: 'Démarrer une fonctionnalité' },
        { value: 'start-release', label: 'Démarrer une version' },
        { value: 'start-hotfix', label: 'Démarrer un correctif' },
      ];
      if (current) opts.unshift({ value: `finish-${current}`, label: `Terminer ${cur}` });
      const r = await dlg.form({
        title: 'Git-flow',
        okLabel: 'Continuer',
        fields: [
          { name: 'action', label: 'Action', type: 'select', value: opts[0].value, options: opts },
          { name: 'name', label: 'Nom', type: 'text', placeholder: 'ma-fonctionnalite ou 1.2.0', visible: (v) => String(v.action).startsWith('start') },
          { name: 'tagMessage', label: 'Message du tag', type: 'text', visible: (v) => v.action === 'finish-release' || v.action === 'finish-hotfix' },
          { name: 'keepBranch', label: 'Conserver la branche', type: 'checkbox', value: false, visible: (v) => String(v.action).startsWith('finish') },
        ],
      });
      if (!r) return;
      const [verb, type] = String(r.action).split('-') as ['start' | 'finish', 'feature' | 'release' | 'hotfix'];
      if (verb === 'start') {
        if (!r.name?.trim()) return;
        await run('Git-flow…', () => api.flowStart(repo, type, r.name.trim()));
      } else {
        const name = cur.slice(cfg[type].length);
        await run('Git-flow…', () => api.flowFinish(repo, type, name, { tagMessage: r.tagMessage, keepBranch: r.keepBranch }));
      }
    },
  };
  return a;
}

export type Actions = ReturnType<typeof useActions>;
