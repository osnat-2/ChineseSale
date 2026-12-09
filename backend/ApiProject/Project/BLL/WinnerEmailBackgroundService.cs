using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Project.Bll.Interfaces;
using Project.Dal.Interfaces;

namespace Project.Bll
{
    public sealed class WinnerEmailBackgroundService : BackgroundService
    {
        private readonly WinnerEmailQueue queue;
        private readonly IServiceScopeFactory serviceScopeFactory;
        private readonly ILogger<WinnerEmailBackgroundService> logger;

        public WinnerEmailBackgroundService(
            WinnerEmailQueue queue,
            IServiceScopeFactory serviceScopeFactory,
            ILogger<WinnerEmailBackgroundService> logger)
        {
            this.queue = queue;
            this.serviceScopeFactory = serviceScopeFactory;
            this.logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            await foreach (var lotteryId in queue.ReadAllAsync(stoppingToken))
            {
                try
                {
                    await using var scope = serviceScopeFactory.CreateAsyncScope();
                    var winnerDal = scope.ServiceProvider.GetRequiredService<IWinnerDal>();
                    var emailService = scope.ServiceProvider.GetRequiredService<IEmailService>();
                    var notifications = await winnerDal.GetWinnerNotificationsAsync(lotteryId);

                    foreach (var notification in notifications)
                    {
                        try
                        {
                            await emailService.SendWinnerNotificationAsync(notification);
                        }
                        catch (Exception exception)
                        {
                            logger.LogError(
                                "Winner email delivery failed for winner {WinnerId}. Exception type: {ExceptionType}.",
                                notification.WinnerId,
                                exception.GetType().Name);
                        }
                    }
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    return;
                }
                catch (Exception exception)
                {
                    logger.LogError(
                        exception,
                        "Unable to process winner email notifications for lottery {LotteryId}.",
                        lotteryId);
                }
            }
        }
    }
}
