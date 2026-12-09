using Project.Dto;

namespace Project.Bll.Interfaces
{
    public interface IEmailService
    {
        Task SendWinnerNotificationAsync(WinnerEmailNotification notification);
    }
}