using Microsoft.AspNetCore.Identity.UI.Services;
using Project.Bll.Interfaces;
using Project.Dto;
using System.Net;

namespace Project.Bll
{
    public class EmailService : IEmailService
    {
        private readonly IEmailSender emailSender;

        public EmailService(IEmailSender emailSender)
        {
            this.emailSender = emailSender;
        }

        public Task SendWinnerNotificationAsync(WinnerEmailNotification notification)
        {
            var safeName = WebUtility.HtmlEncode(notification.Name);
            var safePresentName = WebUtility.HtmlEncode(notification.PresentName);
            var body = $"""
                <html>
                    <body>
                        <p>Congratulations, {safeName}!</p>
                        <p>You won: <strong>{safePresentName}</strong>.</p>
                    </body>
                </html>
                """;

            return emailSender.SendEmailAsync(
                notification.Email,
                "Congratulations, you won a prize!",
                body);
        }
    }
}
