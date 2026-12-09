using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Project.Migrations
{
    /// <inheritdoc />
    public partial class LotteryCardIntegrityPhase1 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "LotteryPresent",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    LotteryId = table.Column<int>(type: "int", nullable: false),
                    PresentId = table.Column<int>(type: "int", nullable: false),
                    PresentName = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Description = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ImageUrl = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Price = table.Column<int>(type: "int", nullable: false),
                    WinnersCount = table.Column<int>(type: "int", nullable: false),
                    TicketsSold = table.Column<int>(type: "int", nullable: false),
                    WinnersDrawn = table.Column<int>(type: "int", nullable: false),
                    DonorName = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CategoryName = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    DrawnAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedBy = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LotteryPresent", row => row.Id);
                    table.ForeignKey(
                        name: "FK_LotteryPresent_Lottery_LotteryId",
                        column: row => row.LotteryId,
                        principalTable: "Lottery",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_LotteryPresent_Present_PresentId",
                        column: row => row.PresentId,
                        principalTable: "Present",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.AddColumn<int>(
                name: "LotteryPresentId",
                table: "Winner",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "DrawnAt",
                table: "Lottery",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Status",
                table: "Lottery",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "LotteryId",
                table: "Card",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "PaidAt",
                table: "Card",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "UnitPrice",
                table: "Card",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "Card",
                type: "int",
                nullable: true);

            migrationBuilder.Sql(
                """
                IF EXISTS (
                    SELECT 1
                    FROM Lottery
                    WHERE IsActive = 1 AND IsDeleted = 0 AND IsMadeOut = 0
                    GROUP BY IsActive, IsDeleted, IsMadeOut
                    HAVING COUNT(*) > 1
                )
                BEGIN
                    ;THROW 51000, 'Migration stopped: more than one open lottery exists; resolve it before retrying.', 1;
                END;

                IF EXISTS (
                    SELECT 1
                    FROM Lottery
                    GROUP BY YEAR(Time)
                    HAVING COUNT(*) > 1
                )
                BEGIN
                    ;THROW 51000, 'Migration stopped: more than one lottery exists for a calendar year; resolve it before retrying.', 1;
                END;

                IF EXISTS (SELECT 1 FROM Card)
                   AND NOT EXISTS (SELECT 1 FROM Lottery)
                BEGIN
                    ;THROW 51000, 'Migration stopped: cards exist but no lottery exists to assign them to.', 1;
                END;

                DECLARE @conflictingCardIds nvarchar(max);
                SELECT @conflictingCardIds =
                    STRING_AGG(CONVERT(nvarchar(max), conflicts.CardId), ',')
                FROM (
                    SELECT CardId
                    FROM Winner
                    GROUP BY CardId
                    HAVING COUNT(DISTINCT LotteryId) > 1
                ) AS conflicts;

                IF @conflictingCardIds IS NOT NULL
                BEGIN
                    DECLARE @conflictMessage nvarchar(2048) =
                        CONCAT('Migration stopped: cards are referenced by winners in multiple lotteries: ',
                               @conflictingCardIds,
                               '. Resolve these records before retrying.');
                    ;THROW 51000, @conflictMessage, 1;
                END;

                UPDATE Lottery
                SET Status = CASE WHEN IsMadeOut = 1 THEN 1 ELSE 0 END,
                    DrawnAt = CASE
                        WHEN IsMadeOut = 1 THEN COALESCE(UpdatedAt, CreatedAt)
                        ELSE NULL
                    END;

                IF EXISTS (
                    SELECT 1
                    FROM Winner AS winner
                    LEFT JOIN Present AS present ON present.Id = winner.PresentId
                    LEFT JOIN [User] AS donor ON donor.Id = present.DonorId
                    LEFT JOIN Category AS category ON category.Id = present.CategoryId
                    WHERE present.Id IS NULL OR donor.Id IS NULL OR category.Id IS NULL
                )
                BEGIN
                    ;THROW 51000, 'Migration stopped: a winner references a present with a missing present, donor, or category; repair those references before retrying.', 1;
                END;

                ;WITH WinnerPresentPairs AS (
                    SELECT
                        winner.LotteryId,
                        winner.PresentId,
                        COALESCE(lottery.UpdatedAt, MIN(winner.CreatedAt)) AS DrawnAt,
                        MIN(winner.CreatedAt) AS CreatedAt
                    FROM Winner AS winner
                    INNER JOIN Lottery AS lottery ON lottery.Id = winner.LotteryId
                    GROUP BY winner.LotteryId, winner.PresentId, lottery.UpdatedAt
                )
                INSERT INTO LotteryPresent (
                    LotteryId, PresentId, PresentName, Description, ImageUrl, Price,
                    WinnersCount, TicketsSold, WinnersDrawn, DonorName, CategoryName,
                    DrawnAt, IsActive, IsDeleted, CreatedAt, UpdatedAt, DeletedAt, CreatedBy
                )
                SELECT
                    pairs.LotteryId,
                    present.Id,
                    present.Name,
                    present.Description,
                    present.ImageUrl,
                    present.Price,
                    present.Quantity,
                    0,
                    0,
                    donor.Name,
                    category.Name,
                    pairs.DrawnAt,
                    1,
                    0,
                    pairs.CreatedAt,
                    NULL,
                    NULL,
                    0
                FROM WinnerPresentPairs AS pairs
                INNER JOIN Present AS present ON present.Id = pairs.PresentId
                INNER JOIN [User] AS donor ON donor.Id = present.DonorId
                INNER JOIN Category AS category ON category.Id = present.CategoryId;

                UPDATE winner
                SET LotteryPresentId = snapshot.Id
                FROM Winner AS winner
                INNER JOIN LotteryPresent AS snapshot
                    ON snapshot.LotteryId = winner.LotteryId
                   AND snapshot.PresentId = winner.PresentId;

                UPDATE card
                SET UserId = card.CreatedBy,
                    UnitPrice = present.Price,
                    PaidAt = CASE WHEN card.IsPaid = 1 THEN card.UpdatedAt ELSE NULL END
                FROM Card AS card
                LEFT JOIN Present AS present ON present.Id = card.PresentId;

                IF EXISTS (
                    SELECT 1
                    FROM Card AS card
                    LEFT JOIN [User] AS buyer ON buyer.Id = card.UserId
                    LEFT JOIN Present AS present ON present.Id = card.PresentId
                    WHERE buyer.Id IS NULL OR present.Id IS NULL OR card.UnitPrice IS NULL
                )
                BEGIN
                    ;THROW 51000, 'Migration stopped: a card has no valid buyer, present, or price after backfill.', 1;
                END;

                UPDATE card
                SET LotteryId = COALESCE(
                    winnerLottery.LotteryId,
                    CASE WHEN card.IsPaid = 0 THEN openLottery.Id END,
                    sameYearLottery.Id,
                    laterLottery.Id,
                    latestLottery.Id)
                FROM Card AS card
                OUTER APPLY (
                    SELECT TOP (1) winner.LotteryId
                    FROM Winner AS winner
                    WHERE winner.CardId = card.Id
                    ORDER BY winner.LotteryId
                ) AS winnerLottery
                OUTER APPLY (
                    SELECT TOP (1) lottery.Id
                    FROM Lottery AS lottery
                    WHERE lottery.IsActive = 1 AND lottery.IsDeleted = 0 AND lottery.IsMadeOut = 0
                    ORDER BY lottery.Id
                ) AS openLottery
                OUTER APPLY (
                    SELECT TOP (1) lottery.Id
                    FROM Lottery AS lottery
                    WHERE YEAR(lottery.Time) = YEAR(card.CreatedAt)
                    ORDER BY lottery.Time, lottery.Id
                ) AS sameYearLottery
                OUTER APPLY (
                    SELECT TOP (1) lottery.Id
                    FROM Lottery AS lottery
                    WHERE YEAR(lottery.Time) > YEAR(card.CreatedAt)
                    ORDER BY lottery.Time, lottery.Id
                ) AS laterLottery
                OUTER APPLY (
                    SELECT TOP (1) lottery.Id
                    FROM Lottery AS lottery
                    ORDER BY lottery.Time DESC, lottery.Id DESC
                ) AS latestLottery;

                IF EXISTS (SELECT 1 FROM Card WHERE LotteryId IS NULL)
                BEGIN
                    ;THROW 51000, 'Migration stopped: one or more cards could not be assigned to a lottery.', 1;
                END;

                UPDATE snapshot
                SET TicketsSold = (
                        SELECT COUNT(*)
                        FROM Card AS card
                        WHERE card.LotteryId = snapshot.LotteryId
                          AND card.PresentId = snapshot.PresentId
                          AND card.IsPaid = 1
                          AND card.IsActive = 1
                          AND card.IsDeleted = 0),
                    WinnersDrawn = (
                        SELECT COUNT(*)
                        FROM Winner AS winner
                        WHERE winner.LotteryPresentId = snapshot.Id
                          AND winner.IsDeleted = 0)
                FROM LotteryPresent AS snapshot;

                IF EXISTS (SELECT 1 FROM Card WHERE LotteryId IS NULL OR UserId IS NULL OR UnitPrice IS NULL)
                BEGIN
                    ;THROW 51000, 'Migration stopped: card backfill left a required value NULL.', 1;
                END;

                IF EXISTS (SELECT 1 FROM Winner WHERE LotteryPresentId IS NULL)
                BEGIN
                    ;THROW 51000, 'Migration stopped: winner snapshot backfill left a required value NULL.', 1;
                END;

                IF EXISTS (
                    SELECT 1
                    FROM Winner AS winner
                    INNER JOIN Card AS card ON card.Id = winner.CardId
                    INNER JOIN LotteryPresent AS snapshot ON snapshot.Id = winner.LotteryPresentId
                    WHERE card.LotteryId <> snapshot.LotteryId
                       OR card.PresentId <> snapshot.PresentId
                )
                BEGIN
                    ;THROW 51000, 'Migration stopped: winner card lottery/present does not match its lottery-present snapshot.', 1;
                END;
                """);

            migrationBuilder.AlterColumn<int>(
                name: "Status",
                table: "Lottery",
                type: "int",
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int",
                oldNullable: true);

            migrationBuilder.AlterColumn<int>(
                name: "LotteryPresentId",
                table: "Winner",
                type: "int",
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int",
                oldNullable: true);

            migrationBuilder.AlterColumn<int>(
                name: "LotteryId",
                table: "Card",
                type: "int",
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int",
                oldNullable: true);

            migrationBuilder.AlterColumn<int>(
                name: "UserId",
                table: "Card",
                type: "int",
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int",
                oldNullable: true);

            migrationBuilder.AlterColumn<int>(
                name: "UnitPrice",
                table: "Card",
                type: "int",
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int",
                oldNullable: true);

            migrationBuilder.DropIndex(
                name: "IX_Winner_CardId",
                table: "Winner");

            migrationBuilder.CreateIndex(
                name: "IX_Winner_CardId",
                table: "Winner",
                column: "CardId",
                unique: true,
                filter: "[IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_Winner_LotteryPresentId",
                table: "Winner",
                column: "LotteryPresentId");

            migrationBuilder.CreateIndex(
                name: "IX_Card_LotteryId_PresentId_IsPaid",
                table: "Card",
                columns: new[] { "LotteryId", "PresentId", "IsPaid" });

            migrationBuilder.CreateIndex(
                name: "IX_Card_UserId",
                table: "Card",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_LotteryPresent_LotteryId_PresentId",
                table: "LotteryPresent",
                columns: new[] { "LotteryId", "PresentId" },
                unique: true,
                filter: "[IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_LotteryPresent_PresentId",
                table: "LotteryPresent",
                column: "PresentId");

            migrationBuilder.AddForeignKey(
                name: "FK_Card_Lottery_LotteryId",
                table: "Card",
                column: "LotteryId",
                principalTable: "Lottery",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Card_User_UserId",
                table: "Card",
                column: "UserId",
                principalTable: "User",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Winner_LotteryPresent_LotteryPresentId",
                table: "Winner",
                column: "LotteryPresentId",
                principalTable: "LotteryPresent",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Card_Lottery_LotteryId",
                table: "Card");

            migrationBuilder.DropForeignKey(
                name: "FK_Card_User_UserId",
                table: "Card");

            migrationBuilder.DropForeignKey(
                name: "FK_Winner_LotteryPresent_LotteryPresentId",
                table: "Winner");

            migrationBuilder.DropTable(
                name: "LotteryPresent");

            migrationBuilder.DropIndex(
                name: "IX_Winner_CardId",
                table: "Winner");

            migrationBuilder.DropIndex(
                name: "IX_Winner_LotteryPresentId",
                table: "Winner");

            migrationBuilder.DropIndex(
                name: "IX_Card_LotteryId_PresentId_IsPaid",
                table: "Card");

            migrationBuilder.DropIndex(
                name: "IX_Card_UserId",
                table: "Card");

            migrationBuilder.DropColumn(
                name: "LotteryPresentId",
                table: "Winner");

            migrationBuilder.DropColumn(
                name: "DrawnAt",
                table: "Lottery");

            migrationBuilder.DropColumn(
                name: "Status",
                table: "Lottery");

            migrationBuilder.DropColumn(
                name: "LotteryId",
                table: "Card");

            migrationBuilder.DropColumn(
                name: "PaidAt",
                table: "Card");

            migrationBuilder.DropColumn(
                name: "UnitPrice",
                table: "Card");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Card");

            migrationBuilder.CreateIndex(
                name: "IX_Winner_CardId",
                table: "Winner",
                column: "CardId");
        }
    }
}
