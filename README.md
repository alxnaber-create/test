# Seconde — petites annonces

Marketplace légère en HTML, CSS et JavaScript natifs, avec Supabase pour l’authentification, les annonces, les favoris et le stockage des photos. L’hébergement statique peut rester gratuit sur Cloudflare Pages (ou GitHub Pages) ; Supabase propose un palier gratuit pour démarrer. Les limites et conditions des offres évoluent : vérifiez-les avant une mise en production ou une montée en charge.

## Fonctionnalités

- Interface responsive, recherche par titre et ville, catégories et tri par prix.
- Création de compte et connexion par e-mail/mot de passe.
- Publication d’annonces avec description, prix, ville et photo facultative.
- Favoris par compte, annonces publiques et contrôles d’accès par Row Level Security.
- Aucun serveur applicatif à maintenir et aucune dépendance de build.

## Mise en route

1. Créez un projet Supabase et vérifiez les paramètres d’authentification (confirmation d’e-mail, URL du site et URLs de redirection).
2. Dans **Project Settings → API**, copiez l’URL du projet et la clé **publishable** (ou l’ancienne clé `anon`) dans `config.js`. Cette clé est publique par conception et protégée par les politiques RLS. **Ne placez jamais la clé `service_role` dans le navigateur ou dans Git.**
3. Dans Supabase **SQL Editor**, exécutez `supabase/schema.sql`.
4. Servez le dépôt en HTTP local (les modules JavaScript ne fonctionnent pas en ouvrant directement `file://`) : `python3 -m http.server 8000`, puis visitez `http://localhost:8000`.
5. Déployez le contenu du dépôt comme site statique. Cloudflare Pages : créez un projet Pages relié au dépôt, branche `main`, commande de build vide, répertoire de sortie `/`. Dans Supabase, ajoutez ensuite l’URL de production aux URL de redirection d’authentification. GitHub Pages est également possible, mais les chemins du site doivent alors être configurés pour le sous-chemin du dépôt.

## Avant une vraie mise en production

Ce dépôt fournit une base fonctionnelle, pas une plateforme entièrement auditée. Avant d’ouvrir les inscriptions au public :

- Remplacez les coordonnées et le lien de mentions légales provisoires dans `index.html`; publiez des CGU, une politique de confidentialité/cookies et les informations obligatoires de l’éditeur adaptées à votre activité et au droit applicable.
- Ajoutez une procédure de modération, signalement, suppression et traitement des abus. Pour l’instant, les annonces authentifiées sont publiées immédiatement.
- Définissez la politique de confirmation d’e-mail, les limites d’inscription/rate limiting, la récupération de compte et les règles de mot de passe dans Supabase.
- Les coordonnées des vendeurs, la messagerie et le paiement ne sont pas inclus. N’annoncez pas de paiements ou d’achats sécurisés.
- Configurez un nom de domaine, les alertes et sauvegardes nécessaires, et contrôlez les quotas des offres gratuites ; un palier gratuit n’est pas une garantie de disponibilité ni de coût nul à toute échelle.
- Faites relire et tester le schéma, les politiques RLS, l’accessibilité et l’expérience sur appareils réels. Ne mettez jamais de clé privilégiée côté client.

## Stack et coût

- **Frontend / CDN :** fichiers statiques sans compilation, hébergeable gratuitement sur un palier statique.
- **Backend :** Supabase (Postgres, Auth, Storage) sur le palier gratuit pour prototype/petit lancement.
- **Dépendance navigateur :** client Supabase v2 chargé depuis esm.sh. Pour une exploitation sensible, épinglez et auditez une version précise, ou servez le client depuis votre propre build.

Consultez les tarifs et limites actuels de Cloudflare et Supabase avant de choisir un plan : les offres changent.
