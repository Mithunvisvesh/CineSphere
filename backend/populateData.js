// populateData.js
// Adds the sample data. Run it once, after setupDB.js and seedAccounts.js:
// the links below need admin 1 and consumers 1 and 2 to exist.

const { withConnection, runScript } = require('./script');

async function populateData(connection) {
        const [existing] = await connection.query('SELECT Movie_ID FROM Movies LIMIT 1');
        if (existing.length > 0) {
            throw new Error('The Movies table already has data. Nothing was changed.');
        }
        const [admins] = await connection.query('SELECT Admin_ID FROM Admin WHERE Admin_ID = 1');
        const [consumers] = await connection.query('SELECT Consumer_ID FROM Consumers WHERE Consumer_ID IN (1, 2)');
        if (admins.length < 1 || consumers.length < 2) {
            throw new Error('Run seedAccounts.js first: admin 1 and consumers 1 and 2 are needed.');
        }

        // Insert Movies
        const insertMoviesSQL = `
        INSERT INTO Movies (Slug, Movie_Name, Genre, isPremium, Booking_Platform, OTTs, Details, Poster_URL) VALUES
        ('avengers-endgame', 'Avengers Endgame', 'Action, Adventure, Sci-Fi', 1, 'BookMyShow, AMC Theatres', 'Disney+, Amazon Prime', 'After the devastating events of Avengers: Infinity War, the universe is in ruins.', 'posters/poster1.png'),
        ('mandalorian', 'The Mandalorian', 'Action, Adventure, Sci-Fi', 1, '', 'Disney+', 'The travels of a lone bounty hunter in the outer reaches of the galaxy.', 'posters/poster2.png'),
        ('inception', 'Inception', 'Action, Sci-Fi, Thriller', 1, 'PVR Cinemas', 'Netflix, HBO Max', 'A thief who steals corporate secrets through the use of dream-sharing technology is given the inverse task of planting an idea into the mind of a C.E.O.', 'posters/poster3.png'),
        ('tangled', 'Tangled', 'Animation, Adventure, Comedy', 1, 'BookMyShow, AMC Theatres', 'Disney+', 'The magically long-haired Rapunzel has spent her entire life in a tower, but now that a runaway thief has stumbled upon her, she is about to discover the world for the first time—and who she really is.', 'posters/Disney4.png'),
        ('cunk-on-earth', 'Cunk On Earth', 'Documentary, Adventure, History', 1, '', 'Netflix', 'Embark on a glorious journey through ancient history.', 'posters/Documentary1.png'),
        ('facing-ali', 'Facing Ali', 'Documentary, Adventure, Action', 1, 'BookMyShow', 'Amazon Prime', 'Get to know the struggle-some life of Muhammad Ali, the greatest.', 'posters/Documentary2.png'),
        ('how-to-rob-a-bank', 'How To Rob A Bank', 'Documentary, Thriller, Action', 0, '', 'Netflix', 'Watch the true crime documentary of the world''s best bank robber.', 'posters/Documentary3.png'),
        ('house-of-secrets', 'House Of Secrets', 'Documentary, Murder, Mystery', 1, '', 'Netflix', 'Curious to find out what happened to the Buraru family?', 'posters/Documentary4.png'),
        ('curry-and-cyanide', 'Curry And Cyanide', 'Documentary, Murder, Mystery', 0, '', 'Netflix', 'The bone chilling case of cyanide killings.', 'posters/Documentary5.png'),
        ('friends', 'Friends', 'Sitcom, Entertainment, Comedy', 1, '', 'Netflix', 'The all time best friend group!', 'posters/Sitcom1.png'),
        ('the-big-bang-theory', 'The Big Bang Theory', 'Sitcom, Entertainment, Comedy', 0, '', 'Amazon Prime', 'Meet the nerds who have everything messed up except for their equations.', 'posters/Sitcom2.png'),
        ('the-modern-family', 'Modern Family', 'Sitcom, Entertainment, Comedy', 1, '', 'Disney+', 'A story of 3 families and their problems.', 'posters/Sitcom3.png'),
        ('how-i-met-your-mother', 'How I Met Your Mother', 'Sitcom, Entertainment, Comedy', 0, '', 'Disney+', 'Get to know how I met your mother.', 'posters/Sitcom4.png'),
        ('brooklyn-99', 'Brooklyn 99', 'Sitcom, Entertainment, Comedy', 1, '', 'Netflix', 'The station wasn''t this chaotic a while ago, was it?', 'posters/Sitcom5.png'),
        ('horimiya', 'Horimiya', 'Animation, Romance, Slice of Life', 0, '', 'Crunchyroll', 'A popular girl and a quiet boy discover each other''s hidden sides and form an unexpected bond.', 'posters/Anime3.png'),
        ('the-conjuring', 'The Conjuring', 'Horror, Mystery, Thriller', 1, 'BookMyShow', 'Amazon Prime', 'Paranormal investigators Ed and Lorraine Warren work to help a family terrorized by a dark presence in their farmhouse.', 'posters/poster8.png'),
        ('the-batman', 'The Batman', 'Action, Crime, Drama', 1, 'AMC Theatres', 'Amazon Prime', 'Batman ventures into Gotham City''s underworld when a sadistic killer leaves behind a trail of cryptic clues.', 'posters/Action1.png'),
        ('john-wick', 'John Wick: Chapter 2', 'Action, Thriller', 0, 'BookMyShow', 'Amazon Prime', 'After returning to the criminal underworld to repay a debt, John Wick discovers that a large bounty has been put on his life.', 'posters/Action2.png'),
        ('x-men', 'X-Men', 'Action, Adventure, Sci-Fi', 1, 'AMC Theatres', 'Disney+', 'A team of mutants with extraordinary powers are united to stop the evil plans of Magneto, a mutant who wants to declare war on humans.', 'posters/Action4.png'),
        ('spider-man', 'Spider-Man', 'Action, Adventure, Sci-Fi', 0, 'BookMyShow', 'Sony LIV', 'After being bitten by a genetically-altered spider, high school student Peter Parker gains spider-like abilities, which he uses to fight crime and avenge his uncle''s death.', 'posters/Action5.png'),
        ('annabelle', 'Annabelle', 'Horror, Thriller', 1, 'BookMyShow, AMC Theatres', 'Disney+, Amazon Prime', 'A couple begins to experience terrifying supernatural occurrences involving a vintage doll shortly after their home is invaded.', 'posters/Horror1.png'),
        ('rings', 'Rings', 'Horror', 0, 'BookMyShow, AMC Theatres', 'Amazon Prime, Apple TV', 'A young woman becomes worried about her boyfriend when he explores a dark subculture surrounding a mysterious videotape said to kill the watcher seven days after viewing.', 'posters/Horror2.png'),
        ('haunting-of-the-bly-manor', 'The Haunting of Bly Manor', 'Drama, Horror, Mystery', 1, '', 'Netflix', 'A young governess arrives at Bly Manor and soon begins to experience supernatural events connected to the estate''s tragic history.', 'posters/Horror4.png'),
        ('the-grudge', 'The Grudge', 'Horror, Mystery', 0, 'BookMyShow, AMC Theatres', 'Netflix, Amazon Prime', 'A curse born in Japan spreads to a suburban home in the United States, dooming anyone who enters with a violent death.', 'posters/Horror5.png'),
        ('frozen', 'Frozen', 'Animation, Adventure, Family', 0, 'BookMyShow', 'Disney+', 'When the newly crowned Queen Elsa accidentally uses her power to turn things into ice, she inadvertently traps her kingdom in eternal winter.', 'posters/Disney1.png'),
        ('toy-story', 'Toy Story', 'Animation, Adventure, Comedy', 1, 'AMC Theatres', 'Disney+', 'A cowboy doll is profoundly threatened and jealous when a new spaceman figure supplants him as top toy in a boy''s room.', 'posters/Disney2.png'),
        ('the-lion-king', 'The Lion King', 'Animation, Adventure, Drama', 1, 'BookMyShow', 'Disney+', 'Lion prince Simba and his father are targeted by his bitter uncle, who wants to ascend the throne himself.', 'posters/Disney3.png'),
        ('wreck-it-ralph', 'Wreck It Ralph', 'Animation, Adventure, Comedy', 0, 'AMC Theatres', 'Disney+', 'A video game villain wants to be a hero and sets out to fulfill his dream, but his quest brings havoc to the whole arcade.', 'posters/Disney5.png'),
        ('tokyo-ghoul', 'Tokyo Ghoul', 'Animation, Action, Horror', 1, '', 'Netflix, Crunchyroll', 'After a chance encounter with a ghoul, college student Ken Kaneki becomes part-ghoul and must navigate the dangerous world of these flesh-eating creatures.', 'posters/Anime1.png'),
        ('mobile-suit-gundame', 'Mobile Suit Gundam', 'Animation, Action, Sci-Fi', 0, '', 'Crunchyroll', 'In the midst of a war between Earth and space colonies, a young man becomes the pilot of a powerful mobile suit to protect humanity.', 'posters/Anime2.png'),
        ('neon-genesis-evangelion', 'Neon Genesis Evangelion', 'Animation, Action, Psychological', 1, '', 'Netflix', 'Teenagers pilot giant mechs to protect Earth from mysterious beings known as Angels, while grappling with their own inner demons.', 'posters/Anime4.png'),
        ('berserk', 'Berserk: The Golden Age Arc - Memorial Edition', 'Animation, Action, Fantasy, Drama', 1, '', 'Crunchyroll', 'A retelling of the Golden Age arc of Berserk, following Guts'' rise as a mercenary and the tragic downfall of the Band of the Hawk.', 'posters/Anime5.png'),
        ('harry-potter', 'Harry Potter and the Sorcerer''s Stone', 'Adventure, Family, Fantasy', 1, 'BookMyShow', 'Amazon Prime', 'An orphaned boy enrolls in a school of wizardry, where he learns the truth about himself, his family, and the dark forces threatening the magical world.', 'posters/poster4.png'),
        ('the-great-gatsby', 'The Great Gatsby', 'Drama, Romance', 1, 'AMC Theatres', 'Netflix', 'A Midwestern war veteran finds himself drawn to the past and lifestyle of his millionaire neighbor, Jay Gatsby.', 'posters/poster5.png');
        `;

        // Insert Actors
        const insertActorsSQL = `
        INSERT INTO Actors (Actor_Name) VALUES
        ('Robert Downey Jr.'),('Chris Evans'),('Chris Hemsworth'),('Scarlett Johansson'),('Mark Ruffalo'),('Jeremy Renner'),
        ('Pedro Pascal'),
        ('Leonardo DiCaprio'),('Joseph Gordon-Levitt'),('Elliot Page'),('Tom Hardy'),
        ('Mandy Moore'),('Zachary Levi'),('Donna Murphy'),('Ron Perlman'),
        ('Diane Morgan'),
        ('Muhammad Ali'),
        ('Scott Scurlock'),('Shawn Johnson'),
        ('Anita Anand'),('Mukesh Senger'),
        ('Nikhila Henry'),
        ('David Schwimmer'),('Jennifer Aniston'),('Courteney Cox'),('Matthew Perry'),('Matt LeBlanc'),('Lisa Kudrow'),
        ('Jim Parsons'),('Kaley Cuoco'),('Johnny Galecki'),('Simon Helberg'),('Kunal Nayyar'),
        ('Julie Bowen'),('Ty Burrell'),('Sarah Hyland'),('Eric Stonestreet'),('Jesse Tyler Furguson'),('Sofia Vergara'),
        ('Josh Radnor'),('Neil Patrick Harris'),('Cobie Smulders'),('Alyson Hannigan'),('Jason Segel'),('Christin Milioti'),
        ('Andy Samberg'),('Melissa Fumero'),('Andre Braugher'),('Stephanie Beatriz'),('Joe Lo Truglio'),('Terry Crews'),
        ('Haruka Tomatsu'),('Koki Uchiyama'),
        ('Vera Farmiga'),('Patrick Wilson'),('Lili Taylor'),('Ron Livingston'),
        ('Robert Pattinson'),('Zoë Kravitz'),('Paul Dano'),('Jeffrey Wright'),
        ('Keanu Reeves'),('Riccardo Scamarcio'),('Ian McShane'),('Laurence Fishburne'),
        ('Hugh Jackman'),('Patrick Stewart'),('Ian McKellen'),('Famke Janssen'),
        ('Tobey Maguire'),('Kirsten Dunst'),('Willem Dafoe'),('James Franco'),
        ('Annabelle Wallis'),('Ward Horton'),
        ('Matilda Lutz'),('Alex Roe'),
        ('Victoria Pedretti'),('Oliver Jackson-Cohen'),('Kate Seigel'),('Rahul Kohli'),('Henry Thomas'),
        ('Andrea Riseborough'),('John Cho'),
        ('Kristen Bell'),('Jonathan Groff'),('Idina Menzel'),('Santino Fontana'),
        ('Tom Hanks'),('Tim Allen'),
        ('Matthew Broderick'),('James Earl Jones'),
        ('John C. Reilly'),('Sarah Silverman'),
        ('Natsuki Hanae'),('Sora Amamiya'),
        ('Toru Furuya'),('Shuichi Ikeda'),
        ('Megumi Ogata'),('Kotono Mitsuishi'),
        ('Hiroaki Iwanaga'),('Takahiro Sakurai'),('Toa Yukinari'),
        ('Daniel Radcliffe'),('Emma Watson'),('Rupert Grint'),('Michael Gambon'),
        ('Carey Mulligan'),('Joel Edgerton'),
        ('Seiichiro Yamashita'),('Yurie Kozakai');
        `;

        // Insert Acts_in relationships
        const insertActsInSQL = `
        INSERT INTO Acts_in (Movie_ID, Actor_ID) VALUES
        (1, 1),(1, 2),(1, 3),(1, 4),(1, 5),(1, 6),
        (2, 7),
        (3, 8),(3, 9),(3, 10),(3, 11),
        (4, 12),(4, 13),(4, 14),(4, 15),
        (5, 16),
        (6, 17),
        (7, 18),(7, 19),
        (8, 20),(8, 21),
        (9, 22),
        (10, 23),(10, 24),(10, 25),(10, 26),(10, 27),(10, 28),
        (11, 29),(11, 30),(11, 31),(11, 32),(11, 33),
        (12, 34),(12, 35),(12, 36),(12, 37),(12, 38),(12, 39),
        (13, 40),(13, 41),(13, 42),(13, 43),(13, 44),(13, 45),
        (14, 46),(14, 47),(14, 48),(14, 49),(14, 50),(14, 51),
        (15, 52),(15, 53),(15, 110),(15, 111),
        (16, 54),(16, 55),(16, 56),(16, 57),
        (17, 58),(17, 59),(17, 60),(17, 61),
        (18, 62),(18, 63),(18, 64),(18, 65),
        (19, 66),(19, 67),(19, 68),(19, 69),
        (20, 70),(20, 71),(20, 72),(20, 73),
        (21, 74),(21, 75),
        (22, 76),(22, 77),
        (23, 78),(23, 79),(23, 80),(23, 81),(23, 82),
        (24, 83),(24, 84),
        (25, 85),(25, 86),(25, 87),(25, 88),
        (26, 89),(26, 90),
        (27, 91),(27, 92),
        (28, 93),(28, 94),
        (29, 95),(29, 96),
        (30, 97),(30, 98),
        (31, 99),(31, 100),
        (32, 101),(32, 102),(32, 103),
        (33, 104),(33, 105),(33, 106),(33, 107),
        (34, 8),(34, 70),(34, 108),(34, 109);
        `;

        // Insert Admin manages Movies relationships
        const insertManagesSQL = `
        INSERT INTO Manages (Admin_ID, Movie_ID) VALUES
        (1, 1),(1, 2),(1, 3),(1, 4),(1, 5),(1, 6),(1, 7),(1, 8),(1, 9),(1, 10),
        (1, 11),(1, 12),(1, 13),(1, 14),(1, 15),(1, 16),(1, 17),(1, 18),(1, 19),(1, 20),
        (1, 21),(1, 22),(1, 23),(1, 24),(1, 25),(1, 26),(1, 27),(1, 28),(1, 29),(1, 30),
        (1, 31),(1, 32),(1, 33),(1, 34);
        `;

        // Insert Admin manages Actors relationships
        const insertManagesDetailsSQL = `
        INSERT INTO Manages_details (Admin_ID, Actor_ID) VALUES
        (1, 1),(1, 2),(1, 3),(1, 4),(1, 5),(1, 6),(1, 7),(1, 8),(1, 9),(1, 10),
        (1, 11),(1, 12),(1, 13),(1, 14),(1, 15),(1, 16),(1, 17),(1, 18),(1, 19),(1, 20),
        (1, 21),(1, 22),(1, 23),(1, 24),(1, 25),(1, 26),(1, 27),(1, 28),(1, 29),(1, 30),
        (1, 31),(1, 32),(1, 33),(1, 34),(1, 35),(1, 36),(1, 37),(1, 38),(1, 39),(1, 40),
        (1, 41),(1, 42),(1, 43),(1, 44),(1, 45),(1, 46),(1, 47),(1, 48),(1, 49),(1, 50),
        (1, 51),(1, 52),(1, 53),(1, 54),(1, 55),(1, 56),(1, 57),(1, 58),(1, 59),(1, 60),
        (1, 61),(1, 62),(1, 63),(1, 64),(1, 65),(1, 66),(1, 67),(1, 68),(1, 69),(1, 70),
        (1, 71),(1, 72),(1, 73),(1, 74),(1, 75),(1, 76),(1, 77),(1, 78),(1, 79),(1, 80),
        (1, 81),(1, 82),(1, 83),(1, 84),(1, 85),(1, 86),(1, 87),(1, 88),(1, 89),(1, 90),
        (1, 91),(1, 92),(1, 93),(1, 94),(1, 95),(1, 96),(1, 97),(1, 98),(1, 99),(1, 100),
        (1, 101),(1, 102),(1, 103),(1, 104),(1, 105),(1, 106),(1, 107),(1, 108),(1, 109),(1, 110),
        (1, 111);
        `;

        // Insert some sample viewing history
        const insertViewsSQL = `
        INSERT INTO Views (Movie_ID, Consumer_ID) VALUES
        (1, 1),(3, 1),(5, 1),(7, 1),(10, 1),
        (2, 2),(4, 2),(6, 2),(8, 2),(15, 2);
        `;

        // Insert some sample actor views
        const insertViewsActorsSQL = `
        INSERT INTO Views_Actors (Actor_ID, Consumer_ID) VALUES
        (1, 1),(8, 1),(62, 1),(89, 1),
        (7, 2),(29, 2),(58, 2),(104, 2);
        `;

        // Execute all inserts, or none of them
        await connection.beginTransaction();
        try {
            await connection.query(insertMoviesSQL);
            await connection.query(insertActorsSQL);
            await connection.query(insertActsInSQL);
            await connection.query(insertManagesSQL);
            await connection.query(insertManagesDetailsSQL);
            await connection.query(insertViewsSQL);
            await connection.query(insertViewsActorsSQL);
            await connection.commit();
        } catch (err) {
            await connection.rollback();
            if (err.code === 'ER_NO_REFERENCED_ROW_2') {
                throw new Error('The sample data needs a newly created database, where movie and actor numbers start at 1. Nothing was added.');
            }
            throw err;
        }

        console.log('All sample data inserted successfully.');
}

if (require.main === module) runScript(() => withConnection(populateData));

module.exports = { populateData };
