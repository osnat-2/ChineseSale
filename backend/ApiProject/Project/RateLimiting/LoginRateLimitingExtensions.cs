using System.Globalization;
using System.Text.Json;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using Project;

namespace Project.RateLimiting;

public static class LoginRateLimitingExtensions
{
    public static IServiceCollection AddLoginRateLimiting(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var permitLimit = configuration.GetValue("RateLimiting:Login:PermitLimit", 5);
        var windowSeconds = configuration.GetValue("RateLimiting:Login:WindowSeconds", 60);
        if (permitLimit <= 0 || windowSeconds <= 0)
        {
            throw new InvalidOperationException(
                "RateLimiting:Login:PermitLimit and WindowSeconds must be positive values.");
        }

        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy("login", httpContext =>
                RateLimitPartition.GetFixedWindowLimiter(
                    httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = permitLimit,
                        Window = TimeSpan.FromSeconds(windowSeconds),
                        QueueLimit = 0,
                        AutoReplenishment = true,
                        QueueProcessingOrder = QueueProcessingOrder.OldestFirst
                    }));
            options.OnRejected = async (rejection, cancellationToken) =>
            {
                var retryAfterSeconds = rejection.Lease.TryGetMetadata(
                    MetadataName.RetryAfter,
                    out var retryAfter)
                    ? Math.Max(1, (int)Math.Ceiling(retryAfter.TotalSeconds))
                    : windowSeconds;
                var response = rejection.HttpContext.Response;
                response.StatusCode = StatusCodes.Status429TooManyRequests;
                response.Headers["Retry-After"] =
                    retryAfterSeconds.ToString(CultureInfo.InvariantCulture);
                response.ContentType = "application/json";
                await response.WriteAsync(
                    JsonSerializer.Serialize(
                        new Result<string>
                        {
                            Success = false,
                            Message = "Too many login attempts. Please try again later.",
                            Data = null
                        },
                        new JsonSerializerOptions(JsonSerializerDefaults.Web)),
                    cancellationToken);
            };
        });

        return services;
    }
}
