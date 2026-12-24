// Leaderboards.
//
//   const board = tgb.leaderboards.board("main");
//   const { best, improved } = await board.submit(120);   // the player's best score is kept
//   const top = await board.top({ limit: 10 });
//   const mine = await board.me();                         // my score and rank
//
// Boards and their order (`desc`: higher is better, `asc`: lower is better)
// are declared in the game settings (`features.leaderboards`).
export class Leaderboards {
    http;
    playerToken;
    /** `playerToken` returns the current player's token (throws if there is no player). */
    constructor(http, playerToken) {
        this.http = http;
        this.playerToken = playerToken;
    }
    /** A board by its id in `features.leaderboards`. */
    board(id) {
        return new Leaderboard(this.http, id, this.playerToken);
    }
}
export class Leaderboard {
    id;
    http;
    playerToken;
    constructor(http, id, playerToken) {
        this.http = http;
        this.id = id;
        this.playerToken = playerToken;
    }
    /** Submit the current player's score. It is saved only if it beats the previous best. */
    async submit(score) {
        const answer = await this.http.request(`${this.path()}/scores`, {
            method: "POST",
            playerToken: this.playerToken(),
            body: { score },
        });
        return { best: toEntry(answer.best), improved: answer.improved };
    }
    /** The best scores. */
    async top(options = {}) {
        const query = new URLSearchParams();
        if (options.limit !== undefined)
            query.set("limit", String(options.limit));
        if (options.skip !== undefined)
            query.set("skip", String(options.skip));
        const suffix = query.size > 0 ? `?${query}` : "";
        const answer = await this.http.request(this.path() + suffix);
        return answer.entries.map(toEntry);
    }
    /** The current player's score and rank, or `null` if there is no score yet. */
    async me() {
        const answer = await this.http.request(`${this.path()}/me`, {
            playerToken: this.playerToken(),
        });
        return answer.entry && toEntry(answer.entry);
    }
    /** Any player's score and rank, by player id. */
    async player(playerId) {
        const answer = await this.http.request(`${this.path()}/players/${encodeURIComponent(playerId)}`);
        return answer.entry && toEntry(answer.entry);
    }
    path() {
        return `/v1/leaderboards/${encodeURIComponent(this.id)}`;
    }
}
function toEntry(answer) {
    return {
        rank: answer.rank,
        playerId: answer.player_id,
        playerName: answer.player_name,
        score: answer.score,
        achievedAt: answer.achieved_at,
    };
}
