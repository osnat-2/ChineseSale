using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Project.Bll.Interfaces;
using Project.Dal.Interfaces;
using Project.Dto;
using Project.Models;

namespace Project.Bll
{
    public class WinnerService : IWinnerService
    {
        private readonly IWinnerDal winnerDal;
        private readonly WinnerEmailQueue emailQueue;
        private readonly IConfiguration configuration;
        private readonly ILogger<WinnerService> logger;

        public WinnerService(
            IWinnerDal winnerDal,
            WinnerEmailQueue emailQueue,
            IConfiguration configuration,
            ILogger<WinnerService> logger)
        {
            this.winnerDal = winnerDal;
            this.emailQueue = emailQueue;
            this.configuration = configuration;
            this.logger = logger;
        }

        public Task<Result<WinnerResultDto>> GetResultsAsync() =>
            winnerDal.GetResultsAsync();

        public async Task<Result<LotteryDrawResultDto>> DrawOpenLotteryAsync()
        {
            var result = await winnerDal.DrawOpenLotteryAsync();
            var emailEnabled = configuration.GetValue<bool>("Email:Enabled");
            if (!emailEnabled)
            {
                logger.LogDebug("Winner email notifications are disabled.");
                return result;
            }

            if (!result.Success || result.Data == null)
            {
                return result;
            }

            var draws = result.Data.ToArray();
            if (draws.Length != 1)
            {
                logger.LogError(
                    "Lottery draw {SuccessState} returned {DrawCount} result records; winner notifications were not queued.",
                    result.Success,
                    draws.Length);
                return result;
            }

            var lotteryId = draws[0].LotteryId;
            if (!emailQueue.TryQueue(lotteryId))
            {
                logger.LogWarning(
                    "Winner email queue is full; notifications for lottery {LotteryId} were not queued.",
                    lotteryId);
            }

            return result;
        }
    }
}
