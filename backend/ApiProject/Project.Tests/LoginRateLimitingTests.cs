using System.Net;
using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Project.Controllers;
using Project.RateLimiting;
using Xunit;

namespace Project.Tests;

public class LoginRateLimitingTests
{
    [Fact]
    public async Task ExceedingLoginLimit_Returns429WithRetryAfterAndApiErrorBody()
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["RateLimiting:Login:PermitLimit"] = "2",
                ["RateLimiting:Login:WindowSeconds"] = "60"
            })
            .Build();
        var services = new ServiceCollection()
            .AddLogging()
            .AddLoginRateLimiting(configuration)
            .BuildServiceProvider();
        var appBuilder = new ApplicationBuilder(services);
        appBuilder.UseRateLimiter();
        appBuilder.Run(context =>
        {
            context.Response.StatusCode = StatusCodes.Status200OK;
            return Task.CompletedTask;
        });
        var app = appBuilder.Build();
        var endpoint = new Endpoint(
            _ => Task.CompletedTask,
            new EndpointMetadataCollection(new EnableRateLimitingAttribute("login")),
            "login");

        var first = await SendRequestAsync(app, services, endpoint);
        var second = await SendRequestAsync(app, services, endpoint);
        var rejected = await SendRequestAsync(app, services, endpoint);

        Assert.Equal(StatusCodes.Status200OK, first.Response.StatusCode);
        Assert.Equal(StatusCodes.Status200OK, second.Response.StatusCode);
        Assert.Equal(StatusCodes.Status429TooManyRequests, rejected.Response.StatusCode);
        Assert.True(int.TryParse(rejected.Response.Headers["Retry-After"], out var retryAfter));
        Assert.InRange(retryAfter, 1, 60);
        using var reader = new StreamReader(rejected.Response.Body, Encoding.UTF8, leaveOpen: true);
        var body = await reader.ReadToEndAsync();
        Assert.Contains("\"success\":false", body);
        Assert.Contains("\"message\":\"Too many login attempts.", body);
    }

    [Fact]
    public void RateLimitAttribute_IsAppliedOnlyToLogin()
    {
        var login = typeof(UserController).GetMethod(nameof(UserController.LoginUserAsync))!;
        var register = typeof(UserController).GetMethod(nameof(UserController.Register))!;

        Assert.Equal("login", login.GetCustomAttributes(typeof(EnableRateLimitingAttribute), inherit: true)
            .Cast<EnableRateLimitingAttribute>()
            .Single()
            .PolicyName);
        Assert.Empty(register.GetCustomAttributes(typeof(EnableRateLimitingAttribute), inherit: true));
    }

    private static async Task<DefaultHttpContext> SendRequestAsync(
        RequestDelegate app,
        IServiceProvider services,
        Endpoint endpoint)
    {
        var context = new DefaultHttpContext
        {
            RequestServices = services
        };
        context.Connection.RemoteIpAddress = IPAddress.Parse("192.0.2.10");
        context.SetEndpoint(endpoint);
        context.Response.Body = new MemoryStream();
        await app(context);
        context.Response.Body.Position = 0;
        return context;
    }
}
