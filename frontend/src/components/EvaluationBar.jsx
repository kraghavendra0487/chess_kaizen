import React from 'react';

const EvaluationBar = ({ percent, display, orientation }) => {
  const { text, side } = display || { text: "0.0", side: 'w' };
  const isFlipped = orientation === 'black';

  const whitePercent = percent;
  const blackPercent = 100 - percent;

  const hasWhiteAdvantage = side === 'w';

  // Position the label at the extreme end of the bar based on advantage and orientation
  const whiteLabelPosition = isFlipped ? { top: '4px' } : { bottom: '4px' };
  const blackLabelPosition = isFlipped ? { bottom: '4px' } : { top: '4px' };

  return (
    <div className="eval-bar-bg" style={{ flexDirection: isFlipped ? 'column' : 'column-reverse' }}>
      <div className="eval-white-fill" style={{ height: `${whitePercent}%` }}>
        {hasWhiteAdvantage && <span className="eval-label-white" style={whiteLabelPosition}>{text}</span>}
      </div>
      <div className="eval-black-fill" style={{ height: `${blackPercent}%` }}>
        {!hasWhiteAdvantage && <span className="eval-label-black" style={blackLabelPosition}>{text}</span>}
      </div>
    </div>
  );
};

export default EvaluationBar;
