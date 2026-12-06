-- Add at least 10 questions: each game picks 10 different ones.
-- choices: a JSON list of 4 options
-- answer:  which one is right, counting from 0 (0 = first, 3 = last)
-- Note: an apostrophe inside text is written twice, e.g. 'isn''t'

insert into questions (q, choices, answer, fact) values
('What does CSS stand for?',
 '["Computer Style Sheets","Cascading Style Sheets","Creative Style System","Colourful Style Sheets"]',
 1, 'CSS controls how a web page looks: colours, layout and fonts.'),

('Which symbol starts a comment in Python?',
 '["//","--","#","/*"]',
 2, 'JavaScript uses // and SQL uses -- for the same job.'),

('What does GPU stand for?',
 '["General Processing Unit","Graphics Processing Unit","Graphical Power Unit","Game Performance Unit"]',
 1, 'GPUs are also used to train AI models because they do many small sums at once.');