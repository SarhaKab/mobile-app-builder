-- Carte professionnelle d'éducateur sportif (obligatoire en France, Code du sport art. L212-11).
-- Étape séparée : une nouvelle valeur d'énumération ne peut pas servir dans la transaction qui la crée.
alter type document_type add value if not exists 'pro_card';
