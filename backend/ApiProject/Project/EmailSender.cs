using Microsoft.AspNetCore.Identity.UI.Services;
using System.Net;
using System.Net.Mail;

namespace Project
{
    public class EmailSender : IEmailSender
    {
        private readonly IConfiguration configuration;

        public EmailSender(IConfiguration configuration)
        {
            this.configuration = configuration;
        }

        public async Task SendEmailAsync(string email, string subject, string htmlMessage)
        {
            var host = RequiredSetting("Email:SmtpHost");
            var portValue = RequiredSetting("Email:SmtpPort");
            var senderEmail = RequiredSetting("Email:SenderEmail");
            var username = RequiredSetting("Email:SmtpUsername");
            var password = RequiredSetting("Email:SmtpPassword");
            if (!int.TryParse(portValue, out var port) || port is < 1 or > 65535)
            {
                throw new InvalidOperationException("Email:SmtpPort must be a valid TCP port.");
            }

            if (!MailAddress.TryCreate(senderEmail, out var senderAddress) ||
                !MailAddress.TryCreate(email, out var recipientAddress))
            {
                throw new InvalidOperationException("Email sender or recipient address is invalid.");
            }

            var enableSslValue = configuration["Email:EnableSsl"];
            var enableSsl = true;
            if (!string.IsNullOrWhiteSpace(enableSslValue) &&
                !bool.TryParse(enableSslValue, out enableSsl))
            {
                throw new InvalidOperationException("Email:EnableSsl must be a valid boolean.");
            }

            using var client = new SmtpClient(host, port)
            {
                EnableSsl = enableSsl,
                Credentials = new NetworkCredential(username, password)
            };
            using var message = new MailMessage(senderAddress, recipientAddress)
            {
                Subject = subject,
                Body = htmlMessage,
                IsBodyHtml = true
            };

            await client.SendMailAsync(message);
        }

        private string RequiredSetting(string key)
        {
            var value = configuration[key];
            if (string.IsNullOrWhiteSpace(value))
            {
                throw new InvalidOperationException($"{key} must be configured when winner email is enabled.");
            }

            return value;
        }
    }
}
