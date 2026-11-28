set role brb_admin;

-- Premier essai du rôle mécène avec Stripe (commit 507023b), retiré de main le jour même (928e405) mais table restée
-- en base : 4 paiements de test Stripe (cs_test_…), aucun vrai paiement. Les dons passent par Buy Me a Coffee
-- (patron_donation). « if exists » : absente d'une base créée depuis les migrations (tests de bout en bout).
drop table if exists patron_payment;

reset role;
