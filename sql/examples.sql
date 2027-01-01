DO $$ BEGIN IF current_database() <> 'blog_db' THEN RAISE EXCEPTION 'Wrong database'; END IF; END $$;
-- Original example articles. This reserved byline has no valid sign-in email.
INSERT INTO users(name,email,salt,password_hash)
VALUES('Fieldnotes · Sample','system:editorial','','') ON CONFLICT(email) DO NOTHING;
INSERT INTO posts(author_id,title,category,body)
SELECT u.id,s.title,s.category,s.body FROM users u CROSS JOIN
(VALUES
 ('The quiet utility of a paper list','Life','Paper has one surprising advantage over an app. It runs out of space.

A small page makes it easy to see when the day is already full. Adding one more job means moving something else. That little negotiation is the part of planning most worth keeping.

Try a folded sheet tomorrow. Put appointments on the left and three outcomes on the right. At the end of the day, keep only what still matters.'),
 ('What a button can teach us about trust','Technology','A button makes a promise. Its label describes the next thing that will happen, and its response tells the reader whether that promise was kept.

Consider the moment after pressing Save. A quiet change from Save to Saving gives the action a beginning. A timestamp gives it an end. A useful error leaves the draft in place.

Small details like these let people spend less time wondering what the computer is doing.'),
 ('A little more room to think','Design','A margin is the first invitation a page extends to its reader. Before a headline or a photograph comes into focus, the shape of the space around it sets a pace.

Look at a crowded page and cover half of it with a sheet of paper. Which lines become easier to follow? Which words suddenly seem important? This exercise costs nothing and often reveals the next edit.

On a screen, a margin can change with the device. A wide desktop can hold a generous field of empty space. A small phone needs just enough room for the eye to find the beginning of each line again.

The goal is a page that lets the reader pause without losing their place.')
) AS s(title,category,body)
WHERE u.email='system:editorial' AND NOT EXISTS
 (SELECT 1 FROM posts p WHERE p.author_id=u.id AND p.title=s.title);
