using System.Threading.Channels;

namespace Project.Bll
{
    public sealed class WinnerEmailQueue
    {
        private readonly Channel<int> channel = Channel.CreateBounded<int>(
            new BoundedChannelOptions(100)
            {
                SingleReader = true,
                SingleWriter = false,
                FullMode = BoundedChannelFullMode.Wait
            });

        public bool TryQueue(int lotteryId) => channel.Writer.TryWrite(lotteryId);

        public IAsyncEnumerable<int> ReadAllAsync(CancellationToken cancellationToken) =>
            channel.Reader.ReadAllAsync(cancellationToken);
    }
}
