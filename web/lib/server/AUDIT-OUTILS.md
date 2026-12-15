# Audit des outils (15 décembre 2026)

Tous les outils que les Poks peuvent appeler, passés au crible de la [bible](OUTILS.md).
Objectif : des Poks **100 % autonomes**. L'utilisateur n'intervient que pour ce qui le prouve lui :
valider sur son téléphone, donner un code, taper un mot de passe à la rigueur.

Le modèle de référence est un **petit modèle texte gratuit** (Nemotron sur NVIDIA NIM). Il ne lit pas
les images. Un outil qui ne marche qu'avec un gros modèle qui voit est compté comme « ne marche pas ».

## Légende

| | |
|---|---|
| ✅ | Conforme à la bible, marche avec un petit modèle |
| 🟡 | Marche, mais fragile ou trop d'étapes pour un petit modèle |
| 🔴 | Ne marche pas avec un petit modèle texte, ou cassé |
| 🧪 | Écrit et testé en partie, pas encore validé en vrai jusqu'au bout |

« Testé » veut dire : testé de bout en bout aujourd'hui (vrai terrier, fausses pages ou ton instance).
Les autres outils simples n'ont pas été retestés un par un : leur état vient de la lecture du code.

---

## 1. Le verdict en bref

- **Les outils simples marchent** : calcul, dates, météo, mémoire, rappels, missions, documents, fichiers,
  graphiques, serveurs SSH, recherche web. Un appel, un résultat. Rien à changer, sauf du détail.
- **Les outils « en plusieurs gestes » sont le problème** : navigateur bas niveau, souris, clavier.
  Ils supposent un modèle qui enchaîne bien, ou qui voit l'écran. Nemotron ne sait faire ni l'un ni l'autre.
- **Les nouveaux outils guidés vont dans le bon sens** : connexion (`computer_web_signin`), boîte mail
  (`computer_mail_setup`), configuration Google (`connector_connect`). C'est ce modèle qu'il faut généraliser.
- **Le plus gros trou pour l'autonomie** : le Pok ne sait rien faire de l'écran sans le voir, et il ne sait
  pas encore aller chercher tout seul un code reçu par mail quand un site lui en demande un.

---

## 2. Outil par outil

### Navigateur du terrier ou du PC (`computer_web_*`)

| Outil | État | Constat | À faire |
|---|---|---|---|
| `computer_web_signin` | 🧪 | Testé : adresse tapée, nombre affiché, « Rester connecté », boîte ouverte. Deux bugs trouvés et corrigés en vrai (champ caché Microsoft, boîte prise pour une page de code). | Valider avec d'autres sites (Google, SSO d'école autres que Microsoft). Aller chercher le code par mail tout seul (voir §3, P1). |
| `computer_web_open` / `read` / `click` / `type` / `back` | 🟡 | Marchent, mais une tâche demande 5 à 20 appels, avec des numéros d'éléments qui changent. Un petit modèle se perd, recharge, répète. | Garder pour le web « inconnu ». Ajouter `computer_web_fill` (§3, P3) et des outils dédiés pour chaque tâche fréquente. |
| `computer_web_help` | ✅ | Appelé automatiquement sur une page de connexion ; l'utilisateur dit « c'est fait ». | — |
| `computer_tool_save` + `outil_*` | 🟡 | Rejouer une tâche montrée une fois : bonne idée. Rejoue des gestes enregistrés : casse si la page change. | Rejouer par noms d'éléments (déjà en partie), et dire clairement « l'outil a échoué à l'étape N » avec `next`. |

### Navigateur du serveur (`browser_*`)

| Outil | État | Constat | À faire |
|---|---|---|---|
| `browser_open` / `read` / `click` / `type` / `back` | 🟡 | Un **deuxième navigateur**, sur le serveur, sans les sessions du terrier. Deux jeux d'outils presque identiques : le modèle ne sait pas lequel prendre. | Quand le Pok a un terrier, ne plus proposer `browser_*`. À terme, un seul navigateur. |

### Bureau : souris, clavier, capture (`computer_click`, `type`, `key`, `scroll`, `screenshot`)

| Outil | État | Constat | À faire |
|---|---|---|---|
| `computer_click` / `scroll` | 🔴 | Coordonnées en pixels sur une capture : **impossible pour un modèle qui ne voit pas**. Nemotron ne peut pas s'en servir. | Ajouter la lecture de l'écran en texte et le clic par texte (§3, P2). Ne proposer le clic par pixels qu'aux modèles qui voient. |
| `computer_type` / `key` | 🟡 | Marchent si la bonne fenêtre a le curseur, ce que le modèle ne sait pas vérifier sans voir. | Les associer à « mettre telle fenêtre devant » (§3, P2). |
| `computer_screenshot` | 🟡 | Utile pour l'utilisateur. Pour un modèle texte, une image inutile. | Renvoyer aussi le texte lu à l'écran (§3, P2). |
| `computer_open` | ✅ | Ouvre une adresse ou un fichier. | — |

### Commandes et fichiers de l'ordinateur

| Outil | État | Constat | À faire |
|---|---|---|---|
| `computer_run`, `computer_list`, `computer_read`, `computer_write` | ✅ | Un appel, un résultat texte, le mode de l'ordinateur décide. Le plus fiable pour un petit modèle. | — |

### Mail

| Outil | État | Constat | À faire |
|---|---|---|---|
| `computer_mail_setup` | 🧪 | Testé sur ton instance : Thunderbird configuré tout seul, connecté à ta boîte Epitech, boîte synchronisée. Un bug trouvé en vrai et corrigé (verrou du navigateur). **Pas encore vu** : un vrai nouveau mail qui réveille Mail Epitech. | Le vérifier avec un mail de test. |
| Connecteur « Boîte mail » (IMAP : `search_mail`, `read_mail`, `draft_mail`, `send_mail`, `list_folders`) | 🟡 | Marche avec un mot de passe ou un mot de passe d'application. **Ne marche pas** avec Microsoft 365 en SSO (Epitech, la plupart des écoles et entreprises). | Les mêmes outils, mais sur la boîte de Thunderbird (§3, P1). |
| Gmail (`search_mail`, `read_mail`, `create_draft`, `send_mail`) | ✅ | Par l'API Google après `connector_connect`. | — |

### Connecteurs

| Outil | État | Constat | À faire |
|---|---|---|---|
| `connector_connect` | 🟡 | GitHub : tout seul. Google : script pas à pas, le modèle n'intervient qu'en secours. Mais la validation passe **avant** l'exécution, donc **aucune étape n'est affichée** pendant les minutes de configuration (contraire au §6). | Valider d'abord, puis exécuter dans le fil de la conversation avec `progress`. Profiter de la session Google du terrier. |
| `connector_list`, `connector_add` | ✅ | Les clés passent par un repère (`CLÉ_1`), jamais en clair. | — |
| Outils des connecteurs (GitHub, Notion, Linear, Trello, Slack, Home Assistant, Jellyfin, Steam, ntfy, Google Agenda et Drive, MCP…) | ✅ | Chaque appel est un appel d'API : fiable. Les écritures demandent une validation. | Vérifier que chaque description dit **quand** s'en servir, avec les mots de l'utilisateur. |
| Serveurs (`server_status`, `server_logs`, `server_run`) | ✅ | SSH, y compris par Tailscale. | — |

### Le reste (conversation, mémoire, organisation)

| Outils | État | Constat |
|---|---|---|
| `remember`, `list_memories`, `forget`, `suggest_improvement` | ✅ | |
| `set_reminder`, `list_reminders`, `cancel_reminder` | ✅ | |
| `create_mission`, `list_missions`, `stop_mission`, `set_daily_meeting`, `set_random_chat` | ✅ | |
| `todo`, `create_file`, `list_files`, `read_file` | ✅ | |
| `search_documents`, `read_document`, `add_document` | ✅ | |
| `show_chart`, `show_kpi`, `show_table`, `suggest_replies` | ✅ | |
| `calculate`, `date_calc`, `weather`, `convert_currency`, `read_feed`, `search_chats` | ✅ | |
| `web_search`, `read_page` | ✅ | `web_search` seulement si SearXNG est là. |
| `ask_agent`, `group_discussion`, `team_vote`, `get_pok_card` | ✅ | |
| `list_poks`, `create_pok`, `update_pok`, `delete_pok` | ✅ | |
| `send_notification`, `discord_components` | ✅ | |

### Ce qui manque partout

| Problème | Où | À faire |
|---|---|---|
| Pas de banc d'essai dans le dépôt | Tests de bout en bout faits à la main dans un dossier temporaire | Mettre le harnais (faux serveur, fausses pages, vrai terrier) dans `web/tests/e2e/`, lançable d'une commande |
| Le serveur ne sait pas si le modèle voit les images | Fournisseurs IA | Une case « lit les images » par modèle : on n'offre la souris par pixels qu'à ceux-là |
| Pokko Nest (PC) en retard | `nest` | Les nouveautés du terrier (adresse tapée dans la fenêtre de connexion, guetteur de mails) n'y sont pas |

---

## 3. Les nouveaux outils, par priorité

Chacun suit la bible : une intention, le serveur fait les gestes, `status` + `next`, étapes affichées.

### P1 — Les codes et les mails, sans toi

1. **`mail_wait_code`** : « attends le code que tel site vient d'envoyer ». Le Pok surveille la boîte
   Thunderbird, trouve le mail (expéditeur ou mots attendus, moins de 10 minutes), extrait le code ou le
   lien, et le rend. Branché dans `computer_web_signin` : quand un site demande « le code reçu par mail »,
   l'outil va le chercher et le tape tout seul. **Il ne reste à l'utilisateur que la validation sur son téléphone.**
2. **`mail_search` / `mail_read`** sur la boîte de Thunderbird, sans navigateur : chercher, lire, résumer,
   pour toutes les boîtes, Microsoft 365 en SSO compris.
3. **`mail_draft`** : prépare une réponse dans Thunderbird. L'envoi reste une carte à valider.

### P2 — Piloter n'importe quelle application sans voir l'écran

4. **`computer_screen_read`** : lit l'écran du terrier en texte (reconnaissance de caractères, Tesseract),
   avec chaque mot et sa position, plus la liste des fenêtres ouvertes.
5. **`computer_click_text`** : « clique sur Suivant ». Le serveur trouve le texte à l'écran et clique dessus.
   Le clic par pixels n'est plus nécessaire pour un modèle texte.
6. **`computer_app`** : ouvre une application par son nom (Thunderbird, LibreOffice, terminal…), la met
   devant, la ferme. Le clavier va alors au bon endroit.

### P3 — Moins d'appels sur le web

7. **`computer_web_fill`** : remplit un formulaire entier en un appel (« Nom : Jo, Ville : Lyon »), par les
   noms des champs, et dit ce qui manque.
8. **`computer_web_download`** / **envoi de fichiers** : récupérer un fichier téléchargé dans les fichiers du
   Pok, ou envoyer un de ses fichiers dans un formulaire.
9. **`computer_web_find`** : « trouve sur ce site la page où on change son mot de passe ». Navigation guidée
   par le serveur, le modèle ne choisit qu'à la fin.

### P4 — Le confort

10. **Agenda Outlook** par Thunderbird (il a un agenda), comme pour le mail.
11. **Un outil par tâche apprise** plus solide : chaque `outil_*` vérifie qu'il est arrivé au bon endroit avant
    de continuer, et dit précisément où il bloque.

---

## 4. Le plan proposé

1. **Vérifier ce qui est en cours** : un mail de test pour Mail Epitech (`computer_mail_setup` jusqu'au bout).
2. **P1** : `mail_wait_code`, puis `mail_search` / `mail_read`, puis l'intégration dans `computer_web_signin`.
3. **Le banc d'essai** dans le dépôt (`web/tests/e2e/`), pour tester chaque nouvel outil en une commande.
4. **P2** : lecture de l'écran, clic par texte, applications. Case « lit les images » par modèle.
5. **Nettoyage** : `browser_*` masqués quand il y a un terrier ; `connector_connect` avec étapes affichées.
6. **P3** puis **P4**.
7. **Nest** : reporter les nouveautés sur le PC.
